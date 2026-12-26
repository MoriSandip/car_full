import httpStatus from 'http-status';
import catchAsync from '../../app/utils/catchAsync';
import sendResponse from '../../app/utils/sendResponse';
import { PasswordResetService } from './passwordReset.service';

const requestPasswordReset = catchAsync(async (req, res) => {
  const message = await PasswordResetService.requestPasswordReset(
    req.body.email,
    req.body.role,
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message,
    data: null,
  });
});

const verifyPasswordResetOtp = catchAsync(async (req, res) => {
  const result = await PasswordResetService.verifyPasswordResetOtp(
    req.body.email,
    req.body.role,
    req.body.otp,
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Reset code verified. Choose a new password.',
    data: result,
  });
});

const resetPassword = catchAsync(async (req, res) => {
  await PasswordResetService.resetPassword(
    req.body.resetToken,
    req.body.newPassword,
    req.body.confirmPassword,
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message:
      'Your password has been changed successfully. Please sign in again.',
    data: null,
  });
});

export const PasswordResetControllers = {
  requestPasswordReset,
  verifyPasswordResetOtp,
  resetPassword,
};
