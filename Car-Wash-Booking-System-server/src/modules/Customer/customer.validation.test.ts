import assert from 'node:assert/strict';
import test from 'node:test';
import { MAX_IMAGE_BASE64_LENGTH } from '../../app/utils/imageStorage';
import { CustomerValidation } from './customer.validation';

const registrationBody = {
  name: 'Test Customer',
  email: 'customer@example.com',
  phone: '1234567890',
  password: 'NotARealPassword123',
};

test('customer registration accepts profile images up to 15 MB', () => {
  const image = 'A'.repeat(MAX_IMAGE_BASE64_LENGTH);
  assert.doesNotThrow(() =>
    CustomerValidation.registerCustomerValidationSchema.parse({
      body: {
        ...registrationBody,
        profileImage: { image, mimeType: 'image/png' },
      },
    }),
  );
});

test('customer registration rejects profile images larger than 15 MB', () => {
  const image = 'A'.repeat(MAX_IMAGE_BASE64_LENGTH + 1);
  assert.throws(() =>
    CustomerValidation.registerCustomerValidationSchema.parse({
      body: {
        ...registrationBody,
        profileImage: { image, mimeType: 'image/png' },
      },
    }),
  );
});

test('customer profile updates accept existing relative local image paths', () => {
  assert.equal(
    CustomerValidation.updateMyProfileValidationSchema.safeParse({
      body: { imageUrl: '/uploads/images/legacy-photo.jpg' },
    }).success,
    true,
  );
  assert.equal(
    CustomerValidation.updateMyProfileValidationSchema.safeParse({
      body: { imageUrl: '../uploads/images/legacy-photo.jpg' },
    }).success,
    false,
  );
});
