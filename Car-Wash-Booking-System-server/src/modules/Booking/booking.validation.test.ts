import assert from 'node:assert/strict';
import test from 'node:test';
import { createBookingValidationSchema } from './booking.validation';

const individualBooking = {
  societyId: '64b64c0f1f3a5b1d6e7c8a90',
  flatId: '64b64c0f1f3a5b1d6e7c8a91',
  carId: '64b64c0f1f3a5b1d6e7c8a92',
  serviceId: '64b64c0f1f3a5b1d6e7c8a93',
  bookingDate: '2030-07-12',
  bookingTime: '13:45',
  paymentType: 'Individual',
};

test('accepts a customer-selected booking time without an admin-created slot', () => {
  const parsed = createBookingValidationSchema.parse({
    body: individualBooking,
  });

  assert.equal(parsed.body.bookingTime, '13:45');
  assert.equal(parsed.body.slotId, undefined);
});

test('continues validating a legacy slot reference when one is supplied', () => {
  assert.throws(() =>
    createBookingValidationSchema.parse({
      body: { ...individualBooking, slotId: 'not-an-object-id' },
    }),
  );
});
