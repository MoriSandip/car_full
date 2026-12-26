import assert from 'node:assert/strict';
import test from 'node:test';
import AppError from '../../app/errors/AppError';

process.env.JWT_ACCESS_SECRET = 'test-only-email-otp-secret';

test('login and password-reset OTP requests reject unknown role accounts without sending email', async (t) => {
  const [
    { LoginOtpService },
    { PasswordResetService },
    { Customer },
    { EmailOtpThrottle },
    { EmailService },
  ] = await Promise.all([
    import('./loginOtp.service'),
    import('./passwordReset.service'),
    import('../Customer/customer.model'),
    import('./emailOtpThrottle.model'),
    import('./email.service'),
  ]);
  let emailSent = false;

  t.mock.method(EmailOtpThrottle, 'findById', () => ({
    lean: async () => null,
  }) as never);
  t.mock.method(EmailOtpThrottle, 'create', async () => ({}) as never);
  t.mock.method(Customer, 'findOne', async () => null as never);
  t.mock.method(EmailService, 'sendOtp', async () => {
    emailSent = true;
  });

  const assertUserNotFound = (error: unknown) => {
    assert.ok(error instanceof AppError);
    assert.equal(error.statusCode, 404);
    assert.match(error.message, /User does not exist/i);
    return true;
  };

  await assert.rejects(
    LoginOtpService.requestLoginOtp({
      role: 'customer',
      channel: 'email',
      identifier: 'missing@example.com',
    }),
    assertUserNotFound,
  );
  await assert.rejects(
    PasswordResetService.requestPasswordReset(
      'missing@example.com',
      'CUSTOMER',
    ),
    assertUserNotFound,
  );

  assert.equal(emailSent, false);
});
