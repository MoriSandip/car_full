import assert from 'node:assert/strict';
import test from 'node:test';
import { createComplaintSchema } from './complaint.validation';

const payload = {
  category: 'Damage claim',
  subject: 'Damage after wash',
  message: 'A new scratch appeared on the door.',
};

test('damage claims and re-service requests must reference a booking', () => {
  assert.equal(createComplaintSchema.safeParse({body: payload}).success, false);
  assert.equal(
    createComplaintSchema.safeParse({
      body: {...payload, bookingId: '507f1f77bcf86cd799439011'},
    }).success,
    true,
  );
  assert.equal(
    createComplaintSchema.safeParse({
      body: {
        ...payload,
        category: 'Re-service',
        bookingId: '507f1f77bcf86cd799439011',
      },
    }).success,
    true,
  );
});

test('photo evidence is limited to two images and damage claims only', () => {
  const image = 'data:image/jpeg;base64,/9j/2Q==';
  const bookingId = '507f1f77bcf86cd799439011';
  assert.equal(
    createComplaintSchema.safeParse({
      body: {...payload, bookingId, evidence: [image, image]},
    }).success,
    true,
  );
  assert.equal(
    createComplaintSchema.safeParse({
      body: {...payload, bookingId, evidence: [image, image, image]},
    }).success,
    false,
  );
  assert.equal(
    createComplaintSchema.safeParse({
      body: {...payload, bookingId, evidence: ['not-an-image']},
    }).success,
    false,
  );
  assert.equal(
    createComplaintSchema.safeParse({
      body: {
        ...payload,
        category: 'Booking',
        bookingId,
        evidence: [image],
      },
    }).success,
    false,
  );
});
