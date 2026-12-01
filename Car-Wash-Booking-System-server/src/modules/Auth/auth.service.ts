import httpStatus from 'http-status';
import AppError from '../../app/errors/AppError';
import { User } from './auth.model';
import { TLoginUser, TUser } from './auth.interface';
import bcrypt from 'bcrypt';
import { createToken, verifyToken } from './auth.utils';
import config from '../../app/config';
import { Company } from '../Company/company.model';
import { AdminRole } from '../Settings/adminRole.model';
import { Types } from 'mongoose';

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

const loginUserIntoDB = async (payload: TLoginUser) => {
  const { password, email } = payload;
  const user = await User.findOne({ email, role: 'admin' }).select('+password');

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
  if (user.adminRoleId) {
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
  const jwtPayload = {
    userId: user._id,
    email: user.email,
    imageUrl: user.imageUrl,
    role: user.role,
    sessionVersion: user.sessionVersion ?? 0,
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
  return {
    accessToken,
    refreshToken,
    user,
  };
};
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

  const jwtPayload = {
    userId: user._id,
    email: user.email,
    imageUrl: user.imageUrl,
    role: user.role,
    sessionVersion: user.sessionVersion ?? 0,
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
  getAllUserIntoDB,
  refreshToken,
};
