import { z } from 'zod';

const passwordResetRole = z.enum([
  'ADMIN',
  'SUPER_ADMIN',
  'CUSTOMER',
  'WORKER',
]);

const requestPasswordResetValidationSchema = z.object({
  body: z.object({
    email: z.string().trim().email(),
    role: passwordResetRole.optional(),
  }),
});

const resetPasswordValidationSchema = z.object({
  body: z.object({
    resetToken: z.string().min(32).max(200),
    newPassword: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(72, 'Password cannot exceed 72 characters')
      .regex(/[a-z]/, 'Password must contain a lowercase letter')
      .regex(/[A-Z]/, 'Password must contain an uppercase letter')
      .regex(/\d/, 'Password must contain a number'),
    confirmPassword: z.string().min(8).max(72),
  }),
});

const verifyPasswordResetOtpValidationSchema = z.object({
  body: z.object({
    email: z.string().trim().email(),
    role: passwordResetRole.optional(),
    otp: z.string().regex(/^\d{6}$/, 'Enter the 6-digit reset code'),
  }),
});

export const PasswordResetValidation = {
  requestPasswordResetValidationSchema,
  verifyPasswordResetOtpValidationSchema,
  resetPasswordValidationSchema,
};
