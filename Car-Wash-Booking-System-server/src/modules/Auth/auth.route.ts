import express from 'express';
import { UserControllers } from './auth.controller';
import validateRequest from '../../app/middlewares/validateRequest';
import { UserValidation } from './auth.validation';
import auth from '../../app/middlewares/auth';
import { USER_ROLE } from './auth.constant';
import { PasswordResetControllers } from './passwordReset.controller';
import { PasswordResetValidation } from './passwordReset.validation';
import loginRateLimiter from '../../app/middlewares/loginRateLimiter';
import otpRateLimiter from '../../app/middlewares/otpRateLimiter';
import { LoginOtpControllers } from './loginOtp.controller';
import { LoginOtpValidation } from './loginOtp.validation';
// import { UserService } from './auth.service';
const route = express.Router();

route.post(
  '/signup',
  auth(USER_ROLE.admin),
  validateRequest(UserValidation.userValidationSchema),
  UserControllers.createUser,
);
route.post(
  '/login',
  loginRateLimiter,
  validateRequest(UserValidation.loginValidationSchema),
  UserControllers.loginUser,
);
route.post(
  '/logout',
  auth(USER_ROLE.customer, USER_ROLE.worker),
  UserControllers.logoutUser,
);
route.get(
  '/super-admin/bootstrap-status',
  UserControllers.getSuperAdminBootstrapStatus,
);
route.post(
  '/super-admin/register',
  loginRateLimiter,
  validateRequest(UserValidation.superAdminRegistrationValidationSchema),
  UserControllers.registerInitialSuperAdmin,
);
route.post(
  '/super-admin/login',
  loginRateLimiter,
  validateRequest(UserValidation.superAdminLoginValidationSchema),
  UserControllers.loginSuperAdmin,
);
route.post(
  '/super-admin/logout',
  auth(USER_ROLE.superadmin),
  UserControllers.logoutSuperAdminSession,
);
route.get(
  '/super-admin/sessions',
  auth(USER_ROLE.superadmin),
  UserControllers.getSuperAdminSessions,
);
route.delete(
  '/super-admin/sessions/others',
  auth(USER_ROLE.superadmin),
  UserControllers.revokeOtherSuperAdminSessions,
);
route.delete(
  '/super-admin/sessions/:sessionId',
  auth(USER_ROLE.superadmin),
  validateRequest(UserValidation.superAdminSessionIdValidationSchema),
  UserControllers.revokeSuperAdminSession,
);
route.post(
  '/otp/request',
  loginRateLimiter,
  otpRateLimiter,
  validateRequest(LoginOtpValidation.loginOtpRequestValidationSchema),
  LoginOtpControllers.requestLoginOtp,
);
route.post(
  '/otp/verify',
  loginRateLimiter,
  otpRateLimiter,
  validateRequest(LoginOtpValidation.loginOtpVerifyValidationSchema),
  LoginOtpControllers.verifyLoginOtp,
);
route.post(
  '/email/send-otp',
  loginRateLimiter,
  otpRateLimiter,
  validateRequest(LoginOtpValidation.emailLoginOtpRequestValidationSchema),
  LoginOtpControllers.sendEmailOtp,
);
route.post(
  '/email/resend-otp',
  loginRateLimiter,
  otpRateLimiter,
  validateRequest(LoginOtpValidation.emailLoginOtpRequestValidationSchema),
  LoginOtpControllers.sendEmailOtp,
);
route.post(
  '/email/verify-otp',
  loginRateLimiter,
  otpRateLimiter,
  validateRequest(LoginOtpValidation.emailLoginOtpVerifyValidationSchema),
  LoginOtpControllers.verifyEmailOtp,
);
route.post(
  '/password/forgot',
  loginRateLimiter,
  otpRateLimiter,
  validateRequest(PasswordResetValidation.requestPasswordResetValidationSchema),
  PasswordResetControllers.requestPasswordReset,
);
route.post(
  '/password/forgot-otp',
  loginRateLimiter,
  otpRateLimiter,
  validateRequest(PasswordResetValidation.requestPasswordResetValidationSchema),
  PasswordResetControllers.requestPasswordReset,
);
route.post(
  '/password/resend-otp',
  loginRateLimiter,
  otpRateLimiter,
  validateRequest(PasswordResetValidation.requestPasswordResetValidationSchema),
  PasswordResetControllers.requestPasswordReset,
);
route.post(
  '/password/verify-otp',
  loginRateLimiter,
  otpRateLimiter,
  validateRequest(
    PasswordResetValidation.verifyPasswordResetOtpValidationSchema,
  ),
  PasswordResetControllers.verifyPasswordResetOtp,
);
route.post(
  '/password/reset',
  loginRateLimiter,
  otpRateLimiter,
  validateRequest(PasswordResetValidation.resetPasswordValidationSchema),
  PasswordResetControllers.resetPassword,
);
route.get('/', auth(USER_ROLE.admin), UserControllers.getAllUser);
// route.post(
//   '/refresh-token',
//   // validateRequest(AuthValidation.refreshTokenValidationSchema),
//   UserService.refreshToken,
// );

export const authRoutes = route;
