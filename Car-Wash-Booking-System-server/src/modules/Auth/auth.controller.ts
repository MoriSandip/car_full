import httpStatus from 'http-status';
import sendResponse from '../../app/utils/sendResponse';
import catchAsync from '../../app/utils/catchAsync';
import { UserService } from './auth.service';
import checkDataFound from '../../app/utils/checkDataFound';
import { AdminAuditLogService } from '../Settings/auditLog.service';

const createUser = catchAsync(async (req, res) => {
  const result = await UserService.createUserIntoDB(req.body);
  if (result.role === 'admin') {
    await AdminAuditLogService.recordAdminAuditEvent({
      actorId: String(req.user?.userId ?? ''),
      actorEmail: req.user?.email,
      actorRole: req.activityActor?.role === 'SUPER_ADMIN' ? 'superadmin' : 'admin',
      action: 'ADMIN_CREATED',
      targetType: 'Admin',
      targetId: String(result._id),
      companyId: String(result.companyId),
      ip: req.ip,
      userAgent: req.get('user-agent'),
      details: {
        email: result.email,
        adminRoleId: String(result.adminRoleId ?? ''),
      },
    });
  }
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: `${req.body?.role} is created successfully`,
    data: result,
  });
});
const getAllUser = catchAsync(async (req, res) => {
  const result = await UserService.getAllUserIntoDB();
  if (!checkDataFound(result, res)) return;
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'allUser get successfully',
    data: result,
  });
});
const loginUser = catchAsync(async (req, res) => {
  req.activityActor = {
    email: String(req.body.email ?? ""),
    role: "ADMIN",
  };
  let result: Awaited<ReturnType<typeof UserService.loginUserIntoDB>>;
  try {
    result = await UserService.loginUserIntoDB(req.body);
  } catch (error) {
    await AdminAuditLogService.recordAdminAuditEvent({
      actorEmail: req.body.email,
      actorRole: 'admin',
      action: 'ADMIN_LOGIN_FAILED',
      targetType: 'Admin',
      ip: req.ip,
      userAgent: req.get('user-agent'),
      details: { result: 'failed' },
    });
    throw error;
  }
  req.activityActor = {
    id: String(result.user._id),
    name: result.user.name,
    email: result.user.email,
    role: result.user.role === 'superadmin' ? "SUPER_ADMIN" : "ADMIN",
    companyId: String(result.user.companyId ?? ""),
  };
  await AdminAuditLogService.recordAdminAuditEvent({
    actorId: String(result.user._id),
    actorEmail: result.user.email,
    actorRole: result.user.role,
    action: 'ADMIN_LOGIN_SUCCEEDED',
    targetType: 'Admin',
    targetId: String(result.user._id),
    companyId: String(result.user.companyId ?? ''),
    ip: req.ip,
    userAgent: req.get('user-agent'),
    details: { result: 'succeeded' },
  });
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Login successful.',
    data: {
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    },
  });
});

const getSuperAdminBootstrapStatus = catchAsync(async (_req, res) => {
  const status = await UserService.getSuperAdminBootstrapStatus();
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Super Admin registration status retrieved.',
    data: status,
  });
});

const registerInitialSuperAdmin = catchAsync(async (req, res) => {
  const user = await UserService.registerInitialSuperAdmin(req.body);
  const result = await UserService.loginSuperAdminIntoDB({
    email: user.email,
    password: req.body.password,
  });
  req.activityActor = {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: 'SUPER_ADMIN',
  };
  await AdminAuditLogService.recordAdminAuditEvent({
    actorId: String(user._id),
    actorEmail: user.email,
    actorRole: 'super-admin',
    action: 'SUPER_ADMIN_BOOTSTRAPPED',
    targetType: 'Admin',
    targetId: String(user._id),
    ip: req.ip,
    userAgent: req.get('user-agent'),
    details: { registration: 'initial-setup' },
  });
  sendResponse(res, {
    statusCode: httpStatus.CREATED,
    success: true,
    message: 'Super Admin account created successfully.',
    data: {
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    },
  });
});

const loginSuperAdmin = catchAsync(async (req, res) => {
  req.activityActor = {
    email: String(req.body.email ?? ''),
    role: 'SUPER_ADMIN',
  };
  let result: Awaited<ReturnType<typeof UserService.loginSuperAdminIntoDB>>;
  try {
    result = await UserService.loginSuperAdminIntoDB(req.body);
  } catch (error) {
    await AdminAuditLogService.recordAdminAuditEvent({
      actorEmail: req.body.email,
      actorRole: 'super-admin',
      action: 'ADMIN_LOGIN_FAILED',
      targetType: 'Admin',
      ip: req.ip,
      userAgent: req.get('user-agent'),
      details: { result: 'failed', loginRoute: 'super-admin' },
    });
    throw error;
  }
  req.activityActor = {
    id: String(result.user._id),
    name: result.user.name,
    email: result.user.email,
    role: 'SUPER_ADMIN',
  };
  await AdminAuditLogService.recordAdminAuditEvent({
    actorId: String(result.user._id),
    actorEmail: result.user.email,
    actorRole: 'super-admin',
    action: 'ADMIN_LOGIN_SUCCEEDED',
    targetType: 'Admin',
    targetId: String(result.user._id),
    ip: req.ip,
    userAgent: req.get('user-agent'),
    details: { result: 'succeeded', loginRoute: 'super-admin' },
  });
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Super Admin login successful.',
    data: {
      accessToken: result.accessToken,
      refreshToken: result.refreshToken,
    },
  });
});

export const UserControllers = {
  createUser,
  loginUser,
  getSuperAdminBootstrapStatus,
  registerInitialSuperAdmin,
  loginSuperAdmin,
  getAllUser,
};
