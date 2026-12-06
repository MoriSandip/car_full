import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createBookingValidationSchema,
  createComplimentaryBookingValidationSchema,
  grantMembershipWashRecoveryValidationSchema,
} from './booking.validation';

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

test('accepts UPI as an individual booking payment method', () => {
  const parsed = createBookingValidationSchema.parse({
    body: { ...individualBooking, paymentMethod: 'UPI' },
  });

  assert.equal(parsed.body.paymentMethod, 'UPI');
});

test('validates complimentary membership service allocations', () => {
  const parsed = createComplimentaryBookingValidationSchema.parse({
    body: {
      membershipId: '64b64c0f1f3a5b1d6e7c8a94',
      serviceId: individualBooking.serviceId,
      bookingDate: '2030-07-13',
      bookingTime: '09:00',
    },
  });

  assert.equal(parsed.body.bookingTime, '09:00');
  assert.throws(() =>
    createComplimentaryBookingValidationSchema.parse({
      body: {
        membershipId: 'invalid',
        serviceId: individualBooking.serviceId,
        bookingDate: '2030-07-13',
        bookingTime: '09:00',
      },
    }),
  );
});

test('validates make-up wash date, time, and reason', () => {
  const parsed = grantMembershipWashRecoveryValidationSchema.parse({
    body: {
      bookingDate: '2030-07-14',
      bookingTime: '10:30',
      reason: 'Worker unavailable',
    },
  });

  assert.equal(parsed.body.bookingTime, '10:30');
  assert.throws(() =>
    grantMembershipWashRecoveryValidationSchema.parse({
      body: {
        bookingDate: '2030-07-14',
        bookingTime: '25:30',
        reason: 'ok',
      },
    }),
  );
});
