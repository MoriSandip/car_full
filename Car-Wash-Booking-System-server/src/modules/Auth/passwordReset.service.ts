import { randomBytes } from 'crypto';
import httpStatus from 'http-status';
import AppError from '../../app/errors/AppError';
import config from '../../app/config';
import { Customer } from '../Customer/customer.model';
import { Worker } from '../Worker/worker.model';
import { User } from './auth.model';
import { PasswordReset, PasswordResetRole } from './passwordReset.model';
import { EmailService } from './email.service';
import {
  createOtp,
  enforceEmailOtpThrottle,
  hashOtp,
  safeHashEquals,
} from './emailOtp.utils';

const OTP_TTL_MS = 5 * 60 * 1000;
const RESET_TOKEN_TTL_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 5;

const getAccount = (role: PasswordResetRole, email: string) => {
  if (role === 'ADMIN' || role === 'SUPER_ADMIN') {
    return User.findOne({
      email,
      role: role === 'SUPER_ADMIN' ? 'superadmin' : 'admin',
      isDeleted: false,
      userStatus: { $nin: ['blocked', 'block'] },
    });
  }
  if (role === 'CUSTOMER') {
    return Customer.findOne({ email, status: 'ACTIVE' });
  }
  return Worker.findOne({ email, status: 'ACTIVE' });
};

const resolveAccounts = async (
  email: string,
  requestedRole?: PasswordResetRole,
) => {
  const roles: PasswordResetRole[] = requestedRole
    ? [requestedRole]
    : ['ADMIN', 'SUPER_ADMIN', 'CUSTOMER', 'WORKER'];
  const candidates = await Promise.all(
    roles.map(async (role) => ({
      role,
      account: await getAccount(role, email),
    })),
  );
  return candidates.filter((candidate) => candidate.account !== null);
};

const requestPasswordReset = async (
  emailInput: string,
  requestedRole?: PasswordResetRole,
) => {
  const email = emailInput.trim().toLowerCase();
  await enforceEmailOtpThrottle(email);
  const accounts = await resolveAccounts(email, requestedRole);
  if (accounts.length === 0) {
    throw new AppError(
      httpStatus.NOT_FOUND,
      'User does not exist for that email and role.',
    );
  }
  if (accounts.length > 1) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      'Select the role for this email address.',
    );
  }
  const { role } = accounts[0];

  const code = createOtp();
  const expiresAt = new Date(Date.now() + OTP_TTL_MS);
  const challenge = await PasswordReset.findOneAndUpdate(
    { email, role },
    {
      $set: {
        codeHash: hashOtp('password_reset', role, email, code),
        expiresAt,
        attempts: 0,
        consumedAt: null,
        resetTokenHash: null,
        resetTokenExpiresAt: null,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );

  try {
    await EmailService.sendOtp(email, 'password_reset', code);
  } catch (error) {
    await PasswordReset.deleteOne({ _id: challenge._id });
    throw error;
  }
  return 'A password reset code has been sent to your account email.';
};

const verifyPasswordResetOtp = async (
  emailInput: string,
  requestedRole: PasswordResetRole | undefined,
  code: string,
) => {
  const email = emailInput.trim().toLowerCase();
  const challenges = await PasswordReset.find({
    email,
    ...(requestedRole ? { role: requestedRole } : {}),
    expiresAt: { $gt: new Date() },
    consumedAt: null,
    attempts: { $lt: MAX_ATTEMPTS },
  }).limit(4);
  if (challenges.length === 0) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      'The reset code is invalid or expired.',
    );
  }

  const challenge = challenges.find((candidate) =>
    safeHashEquals(
      candidate.codeHash,
      hashOtp('password_reset', candidate.role, email, code),
    ),
  );
  if (!challenge) {
    await PasswordReset.updateMany(
      {
        _id: { $in: challenges.map((candidate) => candidate._id) },
        attempts: { $lt: MAX_ATTEMPTS },
        consumedAt: null,
      },
      { $inc: { attempts: 1 } },
    );
    throw new AppError(
      httpStatus.BAD_REQUEST,
      'The reset code is invalid or expired.',
    );
  }

  const resetToken = randomBytes(32).toString('base64url');
  const resetTokenExpiresAt = new Date(Date.now() + RESET_TOKEN_TTL_MS);
  const consumed = await PasswordReset.findOneAndUpdate(
    {
      _id: challenge._id,
      codeHash: challenge.codeHash,
      expiresAt: { $gt: new Date() },
      consumedAt: null,
      attempts: { $lt: MAX_ATTEMPTS },
    },
    {
      $set: {
        consumedAt: new Date(),
        resetTokenHash: hashOtp('reset_token', '', '', resetToken),
        resetTokenExpiresAt,
        expiresAt: resetTokenExpiresAt,
      },
    },
    { new: true },
  );
  if (!consumed) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      'The reset code is invalid or expired.',
    );
  }
  return { resetToken, expiresAt: resetTokenExpiresAt.toISOString() };
};

const resetPassword = async (
  resetToken: string,
  newPassword: string,
  confirmPassword: string,
) => {
  if (newPassword !== confirmPassword) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Passwords do not match.');
  }
  if (
    newPassword.length < 8 ||
    newPassword.length > 72 ||
    !/[a-z]/.test(newPassword) ||
    !/[A-Z]/.test(newPassword) ||
    !/\d/.test(newPassword)
  ) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      'Use 8-72 characters with at least one uppercase letter, lowercase letter, and number.',
    );
  }
  if (!config.jwt_access_secret) {
    throw new AppError(
      httpStatus.INTERNAL_SERVER_ERROR,
      'Password reset is not configured.',
    );
  }

  const now = new Date();
  const resetTokenHash = hashOtp('reset_token', '', '', resetToken);
  const consumed = await PasswordReset.findOneAndUpdate(
    {
      resetTokenHash,
      resetTokenExpiresAt: { $gt: now },
      consumedAt: { $ne: null },
    },
    {
      $set: {
        resetTokenHash: null,
        resetTokenExpiresAt: null,
        expiresAt: now,
      },
    },
    { new: true },
  ).select('+resetTokenHash');
  if (!consumed) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      'The reset authorization is invalid or expired.',
    );
  }
  await PasswordReset.deleteOne({ _id: consumed._id });

  const account = await getAccount(consumed.role, consumed.email);
  if (!account) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      'The reset authorization is invalid or expired.',
    );
  }
  account.password = newPassword;
  account.sessionVersion = Number(account.sessionVersion ?? 0) + 1;
  await account.save();
  try {
    await EmailService.sendPasswordChanged(consumed.email);
  } catch {
    throw new AppError(
      httpStatus.BAD_GATEWAY,
      'Password changed, but the confirmation email could not be sent. Sign in with the new password.',
    );
  }
};

export const PasswordResetService = {
  requestPasswordReset,
  verifyPasswordResetOtp,
  resetPassword,
};
