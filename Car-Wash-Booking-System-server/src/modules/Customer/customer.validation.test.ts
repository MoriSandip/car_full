import assert from 'node:assert/strict';
import test from 'node:test';
import { CustomerValidation } from './customer.validation';

const registrationBody = {
  name: 'Test Customer',
  email: 'customer@example.com',
  phone: '1234567890',
  password: 'NotARealPassword123',
};

test('customer registration accepts profile images up to 3 MB', () => {
  const image = 'A'.repeat(4 * 1024 * 1024);
  assert.doesNotThrow(() =>
    CustomerValidation.registerCustomerValidationSchema.parse({
      body: {
        ...registrationBody,
        profileImage: { image, mimeType: 'image/png' },
      },
    }),
  );
});

test('customer registration rejects profile images larger than 3 MB', () => {
  const image = 'A'.repeat(4 * 1024 * 1024 + 1);
  assert.throws(() =>
    CustomerValidation.registerCustomerValidationSchema.parse({
      body: {
        ...registrationBody,
        profileImage: { image, mimeType: 'image/png' },
      },
    }),
  );
});
