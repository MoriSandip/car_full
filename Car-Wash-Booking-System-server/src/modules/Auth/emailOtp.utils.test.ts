import assert from 'node:assert/strict';
import { test } from 'node:test';

test('email OTPs are six digits and are stored as scoped HMACs', async () => {
  process.env.JWT_ACCESS_SECRET ||= 'test-only-email-otp-secret';
  const { createOtp, hashOtp, safeHashEquals } =
    await import('./emailOtp.utils');

  const code = createOtp();
  const digest = hashOtp('login', 'customer', 'customer@example.com', code);

  assert.match(code, /^\d{6}$/);
  assert.notEqual(digest, code);
  assert.equal(
    safeHashEquals(
      digest,
      hashOtp('login', 'customer', 'customer@example.com', code),
    ),
    true,
  );
  assert.equal(
    safeHashEquals(
      digest,
      hashOtp('password_reset', 'customer', 'customer@example.com', code),
    ),
    false,
  );
});
