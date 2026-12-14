import { randomUUID } from 'crypto';
import httpStatus from 'http-status';
import jwt, { SignOptions } from 'jsonwebtoken';
import AppError from '../../app/errors/AppError';
import config from '../../app/config';
import { Customer } from '../Customer/customer.model';
import { Worker } from '../Worker/worker.model';
import { User } from './auth.model';
import { LoginOtp } from './loginOtp.model';
import { EmailService } from './email.service';
import { Company } from '../Company/company.model';
import {
  createOtp,
  enforceEmailOtpThrottle,
  hashOtp,
  safeHashEquals,
} from './emailOtp.utils';
import { SuperAdminSessionService } from './superAdminSession.service';
import { verifyToken } from './auth.utils';

const OTP_LIFETIME_MS = 5 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;

type TLoginOtpRequest = {
  role?: 'admin' | 'superadmin' | 'customer' | 'worker';
  channel: 'email' | 'phone';
  identifier: string;
};

const normalizeIdentifier = (
  channel: TLoginOtpRequest['channel'],
  identifier: string,
) =>
  channel === 'email' ? identifier.trim().toLowerCase() : identifier.trim();

const escapeRegex = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const findAccount = async ({ role, channel, identifier }: TLoginOtpRequest) => {
  if (!role) return null;
  const field = channel === 'email' ? 'email' : 'phone';
  if (role === 'admin' || role === 'superadmin') {
    const value =
      channel === 'email'
        ? { $regex: `^${escapeRegex(identifier)}$`, $options: 'i' }
        : identifier;
    return User.findOne({
      [field]: value,
      role: role === 'superadmin' ? 'superadmin' : 'admin',
    });
  }
  if (role === 'customer') {
    return Customer.findOne({ [field]: identifier });
  }
  return Worker.findOne({ [field]: identifier });
};

const isAccountUnavailable = async (
  role: NonNullable<TLoginOtpRequest['role']>,
  account: { toObject: () => Record<string, unknown> },
) => {
  const accountStatus = account.toObject() as {
    status?: string;
    userStatus?: string;
    isDeleted?: boolean;
    companyId?: unknown;
    adminRoleId?: unknown;
    verificationStatus?: string;
  };
  const unavailable =
    accountStatus.isDeleted ||
    (!['admin', 'superadmin'].includes(role) &&
      accountStatus.status !== 'ACTIVE') ||
    (['admin', 'superadmin'].includes(role) &&
      ['blocked', 'block'].includes(String(accountStatus.userStatus))) ||
    (role === 'worker' && accountStatus.verificationStatus === 'Pending');
  if (unavailable) return true;

  if (
    (role === 'customer' || role === 'worker') ||
    (role === 'admin' && accountStatus.adminRoleId)
  ) {
    return !(await Company.exists({
      _id: accountStatus.companyId,
      status: 'ACTIVE',
    }));
  }
  return false;
};

const requestLoginOtp = async (payload: TLoginOtpRequest) => {
  if (payload.channel === 'phone') {
    throw new AppError(
      httpStatus.SERVICE_UNAVAILABLE,
      'Phone OTP is unavailable. Use email verification.',
    );
  }

  const identifier = normalizeIdentifier(payload.channel, payload.identifier);
  if (payload.channel === 'email') {
    await enforceEmailOtpThrottle(identifier);
  }
  let role = payload.role;
  let account = await findAccount({ ...payload, identifier });
  if (!role && payload.channel === 'email') {
    const candidates = await Promise.all(
      (['admin', 'superadmin', 'customer', 'worker'] as const).map(
        async (candidateRole) => {
          const candidate = await findAccount({
            role: candidateRole,
            channel: 'email',
            identifier,
          });
          return candidate &&
            !(await isAccountUnavailable(candidateRole, candidate))
            ? { role: candidateRole, account: candidate }
            : null;
        },
      ),
    );
    const available = candidates.filter(
      (candidate): candidate is NonNullable<typeof candidate> =>
        candidate !== null,
    );
    if (available.length === 0) {
      throw new AppError(
        httpStatus.NOT_FOUND,
        'User does not exist for that email.',
      );
    }
    if (available.length > 1) {
      throw new AppError(
        httpStatus.BAD_REQUEST,
        'Select the role for this email address.',
      );
    }
    if (available.length === 1) {
      role = available[0].role;
      account = available[0].account;
    }
  }
  if (!account || !role || (await isAccountUnavailable(role, account))) {
    throw new AppError(
      httpStatus.NOT_FOUND,
      'User does not exist for the selected role.',
    );
  }
  const code = createOtp();
  const challenge = await LoginOtp.create({
    role,
    channel: payload.channel,
    identifier,
    userId: String(account._id),
    otpHash: hashOtp('login', role, identifier, code),
    expiresAt: new Date(Date.now() + OTP_LIFETIME_MS),
  });
  await LoginOtp.deleteMany({
    role,
    channel: payload.channel,
    identifier,
    _id: { $ne: challenge._id },
  });

  try {
    await EmailService.sendOtp(identifier, 'login', code);
  } catch (error) {
    await challenge.deleteOne();
    throw error;
  }

  return {};
};

const verifyLoginOtp = async (
  payload: TLoginOtpRequest & { code: string },
  context?: { ip?: string; userAgent?: string },
) => {
  const identifier = normalizeIdentifier(payload.channel, payload.identifier);
  const challenge = await LoginOtp.findOne({
    ...(payload.role ? { role: payload.role } : {}),
    channel: payload.channel,
    identifier,
    expiresAt: { $gt: new Date() },
  }).sort({ createdAt: -1 });
  if (!challenge) {
    throw new AppError(
      httpStatus.UNAUTHORIZED,
      'OTP is invalid or expired. Request a new code.',
    );
  }

  const role = challenge.role;
  const matches = safeHashEquals(
    hashOtp('login', role, identifier, payload.code),
    challenge.otpHash,
  );
  if (!matches) {
    const updated = await LoginOtp.findOneAndUpdate(
      { _id: challenge._id, attempts: { $lt: MAX_OTP_ATTEMPTS - 1 } },
      { $inc: { attempts: 1 } },
      { new: true },
    );
    if (!updated) {
      await LoginOtp.deleteOne({ _id: challenge._id });
      throw new AppError(
        httpStatus.TOO_MANY_REQUESTS,
        'Too many incorrect OTP attempts. Request a new code.',
      );
    }
    throw new AppError(httpStatus.UNAUTHORIZED, 'Incorrect OTP.');
  }

  const account = await findAccount({ ...payload, role, identifier });
  if (
    !account ||
    String(account._id) !== challenge.userId ||
    (await isAccountUnavailable(role, account))
  ) {
    await LoginOtp.deleteOne({ _id: challenge._id });
    throw new AppError(
      httpStatus.UNAUTHORIZED,
      'Account could not be verified. Request a new code.',
    );
  }

  const consumed = await LoginOtp.deleteOne({
    _id: challenge._id,
    otpHash: challenge.otpHash,
    expiresAt: { $gt: new Date() },
  });
  if (consumed.deletedCount !== 1) {
    throw new AppError(
      httpStatus.UNAUTHORIZED,
      'OTP is invalid or expired. Request a new code.',
    );
  }

  const userData = account.toObject() as Record<string, unknown>;
  delete userData.password;

  if (role === 'admin' || role === 'superadmin') {
    const sessionId = userData.role === 'superadmin' ? randomUUID() : undefined;
    const jwtPayload = {
      userId: account._id,
      email: String(userData.email ?? ''),
      imageUrl: String(userData.imageUrl ?? ''),
      role: String(userData.role ?? 'admin'),
      sessionVersion: Number(userData.sessionVersion ?? 0),
      ...(sessionId ? { sessionId } : {}),
    };
    const accessToken = jwt.sign(
      jwtPayload,
      config.jwt_access_secret as string,
      {
        expiresIn: config.jwt_access_expires_in as SignOptions['expiresIn'],
      },
    );
    const refreshToken = jwt.sign(
      jwtPayload,
      config.jwt_refresh_secret as string,
      {
        expiresIn: config.jwt_refresh_expires_in as SignOptions['expiresIn'],
      },
    );
    if (sessionId) {
      const refreshPayload = verifyToken(
        refreshToken,
        config.jwt_refresh_secret as string,
      );
      if (!refreshPayload.exp) {
        throw new AppError(
          httpStatus.INTERNAL_SERVER_ERROR,
          'Admin session expiry could not be determined.',
        );
      }
      await SuperAdminSessionService.createSession({
        sessionId,
        userId: account._id,
        sessionVersion: Number(userData.sessionVersion ?? 0),
        ip: context?.ip,
        userAgent: context?.userAgent,
        expiresAt: new Date(refreshPayload.exp * 1000),
      });
    }
    return { accessToken, refreshToken, user: userData, role: userData.role };
  }

  const userRole = role === 'customer' ? 'CUSTOMER' : 'WORKER';
  const accessToken = jwt.sign(
    {
      sub: String(account._id),
      role: userRole,
      email: account.email,
      sessionVersion: Number(userData.sessionVersion ?? 0),
    },
    config.jwt_access_secret as string,
    { expiresIn: '1d' },
  );
  return role === 'customer'
    ? { accessToken, customer: userData, role: userRole }
    : { accessToken, worker: userData, role: userRole };
};

export const LoginOtpService = { requestLoginOtp, verifyLoginOtp };
