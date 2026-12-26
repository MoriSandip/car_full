import httpStatus from 'http-status';
import AppError from '../../app/errors/AppError';
import { User } from './auth.model';
import { TLoginUser, TUser } from './auth.interface';
import bcrypt from 'bcrypt';
import { createToken, verifyToken } from './auth.utils';
import config from '../../app/config';
import { Company } from '../Company/company.model';
import { AdminRole } from '../Settings/adminRole.model';
import mongoose, { Types } from 'mongoose';
import { SuperAdminBootstrapMarker } from './superAdminBootstrap.model';
import { ImageUploadService } from '../Upload/imageUpload.service';
import {
  isSuperAdminSetupSecretConfigured,
  isSuperAdminSetupSecretValid,
} from './superAdminBootstrap.utils';
import { randomUUID } from 'crypto';
import { SuperAdminSession } from './superAdminSession.model';
import { SuperAdminSessionService } from './superAdminSession.service';
import { isSuperAdminSessionActive } from './superAdminSession.utils';

const createUserIntoDB = async (payload: TUser) => {
  const userPayload: TUser = {
    ...payload,
    email: payload.email.trim().toLowerCase(),
  };
  if (payload.companyId) {
    if (payload.role !== 'admin' || !payload.adminRoleId) {
      throw new AppError(
        httpStatus.BAD_REQUEST,
        'Company administrators must have an active administrator role.',
      );
    }
    if (!Types.ObjectId.isValid(payload.companyId)) {
      throw new AppError(httpStatus.BAD_REQUEST, 'Invalid company.');
    }
    const [company, adminRole] = await Promise.all([
      Company.findOne({ _id: payload.companyId, status: 'ACTIVE' }).select('_id'),
      AdminRole.findOne({ _id: payload.adminRoleId, isActive: true }).select('_id'),
    ]);
    if (!company) throw new AppError(httpStatus.NOT_FOUND, 'Active company not found.');
    if (!adminRole) {
      throw new AppError(httpStatus.NOT_FOUND, 'Active administrator role not found.');
    }
    userPayload.companyId = company._id;
    userPayload.adminRoleId = adminRole._id;
  } else if (payload.adminRoleId) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      'An administrator role can only be assigned to a company administrator.',
    );
  }
  const result = await User.create(userPayload);
  return result;
};
const getAllUserIntoDB = async () => {
  const result = await User.find();
  return result;
};

const loginUserIntoDB = async (
  payload: TLoginUser,
  accountType: 'company-admin' | 'super-admin' = 'company-admin',
  context?: { ip?: string; userAgent?: string },
) => {
  const { password, email } = payload;
  const user = await User.findOne({
    email: email.trim().toLowerCase(),
    role: accountType === 'super-admin' ? 'superadmin' : 'admin',
  }).select('+password');

  if (!user) {
    throw new AppError(httpStatus.NOT_FOUND, 'This user is not found !');
  }
  const isDeleted = user?.isDeleted;

  if (isDeleted) {
    throw new AppError(httpStatus.FORBIDDEN, 'This user is deleted !');
  }
  const userStatus = user?.userStatus;

  if (['blocked', 'block'].includes(String(userStatus))) {
    throw new AppError(httpStatus.FORBIDDEN, 'This user is blocked ! !');
  }
  if (accountType === 'company-admin' && user.adminRoleId) {
    const company = await Company.findOne({
      _id: user.companyId,
      status: 'ACTIVE',
    }).select('_id');
    if (!company) {
      throw new AppError(
        httpStatus.FORBIDDEN,
        'Administrator company is inactive or unavailable.',
      );
    }
  }
  //password check
  const checkPassword = await bcrypt.compare(password, user?.password);
  if (!checkPassword) {
    throw new AppError(httpStatus.FORBIDDEN, 'Password do not matched');
  }
  const sessionId = accountType === 'super-admin' ? randomUUID() : undefined;
  const jwtPayload = {
    userId: user._id,
    email: user.email,
    imageUrl: user.imageUrl,
    role: user.role,
    sessionVersion: user.sessionVersion ?? 0,
    ...(sessionId ? { sessionId } : {}),
  };

  const accessToken = createToken(
    jwtPayload,
    config.jwt_access_secret as string,
    config.jwt_access_expires_in as string,
  );

  const refreshToken = createToken(
    jwtPayload,
    config.jwt_refresh_secret as string,
    config.jwt_refresh_expires_in as string,
  );
  if (sessionId) {
    const refreshPayload = verifyToken(
      refreshToken,
      config.jwt_refresh_secret as string,
    );
    if (!refreshPayload.exp) {
      throw new AppError(
        httpStatus.INTERNAL_SERVER_ERROR,
        'Super Admin session expiry could not be determined.',
      );
    }
    await SuperAdminSessionService.createSession({
      sessionId,
      userId: user._id,
      sessionVersion: user.sessionVersion ?? 0,
      ip: context?.ip,
      userAgent: context?.userAgent,
      expiresAt: new Date(refreshPayload.exp * 1000),
    });
  }
  return {
    accessToken,
    refreshToken,
    user,
  };
};

const getSuperAdminBootstrapStatus = async () => {
  const configured = isSuperAdminSetupSecretConfigured(
    config.super_admin_setup_secret,
  );
  const alreadyRegistered =
    Boolean(await SuperAdminBootstrapMarker.exists({ _id: 'initial-super-admin' })) ||
    Boolean(await User.exists({ role: 'superadmin' }));
  return {
    registrationOpen: configured && !alreadyRegistered,
    reason: !configured
      ? 'setup-secret-not-configured'
      : alreadyRegistered
        ? 'already-registered'
        : 'ready',
  };
};

const registerInitialSuperAdmin = async (payload: {
  name: string;
  email: string;
  phone: string;
  password: string;
  setupSecret: string;
  profileImage?: {
    image: string;
    mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  };
}, publicApiOrigin: string) => {
  if (
    !isSuperAdminSetupSecretValid(
      config.super_admin_setup_secret,
      payload.setupSecret,
    )
  ) {
    throw new AppError(
      httpStatus.FORBIDDEN,
      'Super Admin registration is not available. Verify the setup secret or contact the platform operator.',
    );
  }

  const imageUrl = payload.profileImage
    ? (
        await ImageUploadService.uploadImage(
          payload.profileImage.image,
          payload.profileImage.mimeType,
          publicApiOrigin,
        )
      ).url
    : '';

  const session = await mongoose.startSession();
  let createdUserId: Types.ObjectId | undefined;
  try {
    await session.withTransaction(async () => {
      const existing = await User.exists({
        role: 'superadmin',
      }).session(session);
      if (existing) {
        throw new AppError(
          httpStatus.CONFLICT,
          'Initial Super Admin has already been registered.',
        );
      }
      const emailInUse = await User.exists({
        email: payload.email.trim().toLowerCase(),
      }).session(session);
      if (emailInUse) {
        throw new AppError(
          httpStatus.CONFLICT,
          'An account already uses this email address.',
        );
      }

      await SuperAdminBootstrapMarker.create(
        [{ _id: 'initial-super-admin' }],
        { session },
      );
      const [createdUser] = await User.create(
        [
          {
            name: payload.name.trim(),
            email: payload.email.trim().toLowerCase(),
            phone: payload.phone.trim(),
            password: payload.password,
            imageUrl,
            role: 'superadmin',
            adminRoleId: null,
            societyIds: [],
          },
        ],
        { session },
      );
      createdUserId = createdUser._id;
      await SuperAdminBootstrapMarker.updateOne(
        { _id: 'initial-super-admin' },
        { $set: { userId: createdUser._id } },
        { session },
      );
    });
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 11000
    ) {
      throw new AppError(
        httpStatus.CONFLICT,
        'Initial Super Admin has already been registered.',
      );
    }
    throw error;
  } finally {
    await session.endSession();
  }

  if (!createdUserId) {
    throw new AppError(
      httpStatus.INTERNAL_SERVER_ERROR,
      'Super Admin account could not be created.',
    );
  }
  const createdUser = await User.findById(createdUserId);
  if (!createdUser) {
    throw new AppError(
      httpStatus.INTERNAL_SERVER_ERROR,
      'Super Admin account was created but could not be retrieved.',
    );
  }
  return createdUser;
};

const loginSuperAdminIntoDB = (
  payload: TLoginUser,
  context?: { ip?: string; userAgent?: string },
) => loginUserIntoDB(payload, 'super-admin', context);
const refreshToken = async (token: string) => {
  // checking if the given token is valid
  const decoded = verifyToken(token, config.jwt_refresh_secret as string);
  const { userId } = decoded;

  // checking if the user is exist
  const user = await User.findOne({ _id: userId });

  if (!user) {
    throw new AppError(httpStatus.NOT_FOUND, 'This user is not found !');
  }
  // checking if the user is already deleted
  const isDeleted = user?.isDeleted;

  if (isDeleted) {
    throw new AppError(httpStatus.FORBIDDEN, 'This user is deleted !');
  }

  // checking if the user is blocked
  const userStatus = user?.userStatus;

  if (userStatus === 'blocked') {
    throw new AppError(httpStatus.FORBIDDEN, 'This user is blocked ! !');
  }

  const sessionId =
    user.role === 'superadmin' && typeof decoded.sessionId === 'string'
      ? decoded.sessionId
      : undefined;
  if (user.role === 'superadmin') {
    if (!sessionId) {
      throw new AppError(
        httpStatus.UNAUTHORIZED,
        'Please sign in again to activate session management.',
      );
    }
    const session = await SuperAdminSession.findOne({
      _id: sessionId,
      userId: user._id,
      sessionVersion: user.sessionVersion ?? 0,
    }).select('expiresAt revokedAt');
    if (!isSuperAdminSessionActive(session)) {
      throw new AppError(
        httpStatus.UNAUTHORIZED,
        'This session has ended. Please sign in again.',
      );
    }
  }

  const jwtPayload = {
    userId: user._id,
    email: user.email,
    imageUrl: user.imageUrl,
    role: user.role,
    sessionVersion: user.sessionVersion ?? 0,
    ...(sessionId ? { sessionId } : {}),
  };

  const accessToken = createToken(
    jwtPayload,
    config.jwt_access_secret as string,
    config.jwt_access_expires_in as string,
  );

  return {
    accessToken,
  };
};

export const UserService = {
  createUserIntoDB,
  loginUserIntoDB,
  loginSuperAdminIntoDB,
  getSuperAdminBootstrapStatus,
  registerInitialSuperAdmin,
  getAllUserIntoDB,
  refreshToken,
};
