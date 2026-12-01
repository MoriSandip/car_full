import httpStatus from 'http-status';
import catchAsync from '../../app/utils/catchAsync';
import sendResponse from '../../app/utils/sendResponse';
import { LoginOtpService } from './loginOtp.service';
import { AdminAuditLogService } from '../Settings/auditLog.service';

const requestLoginOtp = catchAsync(async (req, res) => {
  const result = await LoginOtpService.requestLoginOtp(req.body);
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: `Development OTP prepared for ${result.destination}.`,
    data: result,
  });
});

const verifyLoginOtp = catchAsync(async (req, res) => {
  let result: Awaited<ReturnType<typeof LoginOtpService.verifyLoginOtp>>;
  try {
    result = await LoginOtpService.verifyLoginOtp(req.body);
  } catch (error) {
    if (req.body.role === 'admin') {
      await AdminAuditLogService.recordAdminAuditEvent({
        actorEmail:
          req.body.channel === 'email' ? req.body.identifier : undefined,
        actorRole: 'admin',
        action: 'ADMIN_LOGIN_FAILED',
        targetType: 'Admin',
        ip: req.ip,
        userAgent: req.get('user-agent'),
        details: { method: 'otp', result: 'failed' },
      });
    }
    throw error;
  }
  if (result.role === 'admin' && 'user' in result) {
    const admin = result.user as Record<string, unknown>;
    await AdminAuditLogService.recordAdminAuditEvent({
      actorId: String(admin._id ?? ''),
      actorEmail: String(admin.email ?? ''),
      actorRole: 'admin',
      action: 'ADMIN_LOGIN_SUCCEEDED',
      targetType: 'Admin',
      targetId: String(admin._id ?? ''),
      companyId: String(admin.companyId ?? ''),
      ip: req.ip,
      userAgent: req.get('user-agent'),
      details: { method: 'otp', result: 'succeeded' },
    });
  }
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Login successful.',
    data: result,
  });
});

export const LoginOtpControllers = { requestLoginOtp, verifyLoginOtp };
