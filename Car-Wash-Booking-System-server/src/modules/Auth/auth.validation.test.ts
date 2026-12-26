import assert from 'node:assert/strict';
import test from 'node:test';
import { UserValidation } from './auth.validation';

const registrationBody = {
  name: 'Test Super Admin',
  email: 'superadmin@example.com',
  phone: '1234567890',
  password: 'NotARealPassword123',
  setupSecret: 's'.repeat(32),
};

test('Super Admin registration accepts a request without a profile image', () => {
  assert.doesNotThrow(() =>
    UserValidation.superAdminRegistrationValidationSchema.parse({
      body: registrationBody,
    }),
  );
});

test('Super Admin registration accepts an optional supported profile image', () => {
  assert.doesNotThrow(() =>
    UserValidation.superAdminRegistrationValidationSchema.parse({
      body: {
        ...registrationBody,
        profileImage: { image: 'dGVzdA==', mimeType: 'image/png' },
      },
    }),
  );
});
