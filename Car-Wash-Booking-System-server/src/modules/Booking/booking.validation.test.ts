import assert from 'node:assert/strict';
import test from 'node:test';
import {
  customerAvailabilityValidationSchema,
  assignMembershipWorkerRangeValidationSchema,
  assignWorkerRangeValidationSchema,
  bookingWorkerRosterValidationSchema,
  createBookingValidationSchema,
  createBookingsBatchValidationSchema,
  createComplimentaryBookingValidationSchema,
  customerNoShowReviewValidationSchema,
  createBookingScheduleOfferValidationSchema,
  grantMembershipWashRecoveryValidationSchema,
  respondToBookingScheduleOfferValidationSchema,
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
  assert.equal(parsed.body.startDate, undefined);
  assert.equal(parsed.body.endDate, undefined);
});

test('validates bulk worker assignment date ranges', () => {
  const parsed = assignMembershipWorkerRangeValidationSchema.parse({
    params: { membershipId: individualBooking.societyId },
    body: {
      workerId: individualBooking.carId,
      startDate: '2030-07-12',
      endDate: '2030-08-30',
    },
  });
  assert.equal(parsed.body.startDate, '2030-07-12');
  assert.throws(() =>
    assignMembershipWorkerRangeValidationSchema.parse({
      params: { membershipId: individualBooking.societyId },
      body: {
        workerId: individualBooking.carId,
        startDate: '2030-08-30',
        endDate: '2030-07-12',
      },
    }),
  );
  assert.equal(
    assignMembershipWorkerRangeValidationSchema.safeParse({
      params: { membershipId: individualBooking.societyId },
      body: {
        workerId: individualBooking.carId,
        startDate: '2030-02-30',
        endDate: '2030-03-01',
      },
    }).success,
    false,
  );
});

test('validates a single request containing a booking ID range batch', () => {
  const parsed = assignWorkerRangeValidationSchema.parse({
    body: {
      bookingIds: [individualBooking.carId, individualBooking.serviceId],
      workerId: individualBooking.flatId,
      startDate: '2030-07-12',
      endDate: '2030-08-30',
    },
  });
  assert.equal(parsed.body.bookingIds.length, 2);
  assert.equal(
    assignWorkerRangeValidationSchema.safeParse({
      body: {
        bookingIds: [individualBooking.carId, individualBooking.carId],
        workerId: individualBooking.flatId,
        startDate: '2030-07-12',
        endDate: '2030-08-30',
      },
    }).success,
    false,
  );
});

test('validates booking IDs before looking up worker availability', () => {
  assert.equal(
    bookingWorkerRosterValidationSchema.safeParse({
      params: { id: individualBooking.carId },
    }).success,
    true,
  );
  assert.equal(
    bookingWorkerRosterValidationSchema.safeParse({
      params: { id: 'not-an-object-id' },
    }).success,
    false,
  );
});

test('accepts date-only customer booking requests', () => {
  const { bookingTime: _bookingTime, ...dateOnlyBooking } = individualBooking;
  const parsed = createBookingValidationSchema.parse({
    body: dateOnlyBooking,
  });

  assert.equal(parsed.body.bookingTime, undefined);
  assert.equal(parsed.body.slotId, undefined);
});

test('validates flexible booking windows and fixed-time preferences', () => {
  const flexible = createBookingValidationSchema.parse({
    body: {
      ...individualBooking,
      bookingTime: undefined,
      schedulingPreference: 'Window',
      preferredTimeStart: '07:00',
      preferredTimeEnd: '10:00',
    },
  });
  assert.equal(flexible.body.schedulingPreference, 'Window');
  assert.equal(flexible.body.preferredTimeStart, '07:00');
  assert.equal(flexible.body.preferredTimeEnd, '10:00');

  const fixed = createBookingValidationSchema.parse({
    body: {
      ...individualBooking,
      schedulingPreference: 'Fixed',
      preferredTimeStart: '13:45',
    },
  });
  assert.equal(fixed.body.schedulingPreference, 'Fixed');
  assert.equal(fixed.body.preferredTimeStart, '13:45');

  assert.equal(
    createBookingValidationSchema.safeParse({
      body: {
        ...individualBooking,
        bookingTime: undefined,
        schedulingPreference: 'Window',
        preferredTimeStart: '10:00',
        preferredTimeEnd: '07:00',
      },
    }).success,
    false,
  );
  assert.equal(
    createBookingValidationSchema.safeParse({
      body: {
        ...individualBooking,
        bookingTime: undefined,
        schedulingPreference: 'Window',
        preferredTimeStart: '07:00',
      },
    }).success,
    false,
  );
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

test('validates one booking entry with date-range bounds', () => {
  const parsed = createBookingsBatchValidationSchema.parse({
    body: {
      bookings: [
        {
          ...individualBooking,
          startDate: '2030-07-12',
          endDate: '2030-07-13',
        },
      ],
    },
  });
  assert.equal(parsed.body.bookings.length, 1);
  assert.equal(
    parsed.body.bookings[0].startDate?.toISOString(),
    '2030-07-12T00:00:00.000Z',
  );
  assert.equal(
    parsed.body.bookings[0].endDate?.toISOString(),
    '2030-07-13T00:00:00.000Z',
  );
  assert.throws(() =>
    createBookingsBatchValidationSchema.parse({
      body: {
        bookings: [
          parsed.body.bookings[0],
          {
            ...parsed.body.bookings[0],
            bookingDate: new Date('2030-07-13T00:00:00.000Z'),
          },
        ],
      },
    }),
  );
  assert.throws(() =>
    createBookingsBatchValidationSchema.parse({
      body: { bookings: [] },
    }),
  );
});

test('rejects invalid booking range bounds and booking dates outside the range', () => {
  for (const range of [
    { startDate: '2030-07-12' },
    { startDate: '2030-07-14', endDate: '2030-07-13' },
    { startDate: '2030-07-12', endDate: '2030-07-13', bookingDate: '2030-07-14' },
  ]) {
    assert.equal(
      createBookingsBatchValidationSchema.safeParse({
        body: {
          bookings: [{ ...individualBooking, ...range }],
        },
      }).success,
      false,
    );
  }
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

test('validates admin schedule offers and customer responses', () => {
  const params = { id: '507f1f77bcf86cd799439011' };
  const offer = createBookingScheduleOfferValidationSchema.parse({
    params,
    body: {
      bookingDate: '2030-07-14',
      bookingTime: '10:30',
      reason: 'Worker coverage is unavailable at the requested time.',
    },
  });
  assert.equal(offer.body.bookingTime, '10:30');
  assert.equal(
    createBookingScheduleOfferValidationSchema.safeParse({
      params,
      body: {
        bookingDate: '2030-07-14',
        bookingTime: '25:30',
        reason: 'Worker unavailable',
      },
    }).success,
    false,
  );
  assert.equal(
    respondToBookingScheduleOfferValidationSchema.safeParse({
      params,
      body: { decision: 'accept' },
    }).success,
    true,
  );
  assert.equal(
    respondToBookingScheduleOfferValidationSchema.safeParse({
      params,
      body: { decision: 'maybe' },
    }).success,
    false,
  );
});
