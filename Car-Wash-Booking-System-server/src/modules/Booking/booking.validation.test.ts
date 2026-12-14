import assert from 'node:assert/strict';
import test from 'node:test';
import {
  customerAvailabilityValidationSchema,
  createBookingValidationSchema,
  createBookingsBatchValidationSchema,
  createComplimentaryBookingValidationSchema,
  customerNoShowReviewValidationSchema,
  grantMembershipWashRecoveryValidationSchema,
} from './booking.validation';
import { normalizeBatchBookingDate } from './bookingBatch.utils';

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

  test('validates customer availability queries and caps the date window at 31 days', () => {
    const parsed = customerAvailabilityValidationSchema.parse({
      query: {
        societyId: individualBooking.societyId,
        serviceId: individualBooking.serviceId,
        from: '2030-07-12',
        to: '2030-08-11',
      },
    });
    assert.equal(parsed.query.from, '2030-07-12');
    assert.throws(() =>
      customerAvailabilityValidationSchema.parse({
        query: {
          societyId: individualBooking.societyId,
          serviceId: individualBooking.serviceId,
          from: '2030-07-12',
          to: '2030-08-12',
        },
      }),
    );
  });

  assert.equal(parsed.body.bookingTime, '13:45');
  assert.equal(parsed.body.slotId, undefined);
});

test('accepts date-only customer booking requests', () => {
  const { bookingTime: _bookingTime, ...dateOnlyBooking } = individualBooking;
  const parsed = createBookingValidationSchema.parse({
    body: dateOnlyBooking,
  });

  assert.equal(parsed.body.bookingTime, undefined);
  assert.equal(parsed.body.slotId, undefined);
});

test('customer no-show review requires a decision and investigation note', () => {
  const params = {id: '507f1f77bcf86cd799439011'};
  assert.equal(
    customerNoShowReviewValidationSchema.safeParse({
      params,
      body: {decision: 'confirm', note: 'Customer was contacted twice'},
    }).success,
    true,
  );
  assert.equal(
    customerNoShowReviewValidationSchema.safeParse({
      params,
      body: {decision: 'confirm', note: ''},
    }).success,
    false,
  );
});

test('continues validating a legacy slot reference when one is supplied', () => {
  assert.throws(() =>
    createBookingValidationSchema.parse({
      body: { ...individualBooking, slotId: 'not-an-object-id' },
    }),
  );
});

test('validates all booking entries in a date-range request', () => {
  const parsed = createBookingsBatchValidationSchema.parse({
    body: { bookings: [individualBooking, { ...individualBooking, bookingDate: '2030-07-13' }] },
  });
  assert.equal(parsed.body.bookings.length, 2);
  assert.throws(() =>
    createBookingsBatchValidationSchema.parse({
      body: { bookings: [] },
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
      complimentaryServiceId: individualBooking.serviceId,
      bookingDate: '2030-07-13',
      bookingTime: '09:00',
    },
  });

  assert.equal(parsed.body.bookingTime, '09:00');
  assert.throws(() =>
    createComplimentaryBookingValidationSchema.parse({
      body: {
        membershipId: '64b64c0f1f3a5b1d6e7c8a94',
        serviceId: individualBooking.serviceId,
        bookingDate: '2030-07-13',
        bookingTime: '09:00',
      },
    }),
  );
  assert.throws(() =>
    createComplimentaryBookingValidationSchema.parse({
      body: {
        membershipId: 'invalid',
        complimentaryServiceId: individualBooking.serviceId,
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

test('normalizes serialized booking dates used by batch requests', () => {
  const { date, dateKey } = normalizeBatchBookingDate('2030-07-12');

  assert.equal(date.toISOString(), '2030-07-12T00:00:00.000Z');
  assert.equal(dateKey, '2030-07-12');
});
