import { z } from 'zod';

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid MongoDB ID');
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be HH:mm');
const trialDateKey = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD')
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, 'Invalid booking date');

export const trialBookingAvailabilityValidationSchema = z.object({
  query: z.object({
    carId: objectId,
    date: trialDateKey,
  }),
});

export const createTrialBookingValidationSchema = z.object({
  body: z
    .object({
      carId: objectId,
      bookingDate: trialDateKey.transform(
        (value) => new Date(`${value}T00:00:00.000Z`),
      ),
      bookingTime: time,
    })
    .strict(),
});

export const trialEligibilityReviewValidationSchema = z.object({
  params: z.object({ id: objectId }),
  body: z
    .object({
      decision: z.enum(['allowRetry', 'consume']),
      note: z.string().trim().min(3).max(500),
    })
    .strict(),
});

const createBody = z
  .object({
    societyId: objectId,
    flatId: objectId,
    carId: objectId,
    serviceId: objectId,
    slotId: objectId.optional(),
    membershipId: objectId.optional(),

    bookingDate: z.coerce.date(),
    startDate: z.coerce.date().optional(),
    endDate: z.coerce.date().optional(),
    bookingTime: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be HH:mm')
      .optional(),
    schedulingPreference: z.enum(['Any', 'Window', 'Fixed']).optional(),
    preferredTimeStart: time.optional(),
    preferredTimeEnd: time.optional(),

    paymentType: z.enum(['Membership', 'Individual']),
    paymentMethod: z.enum(['Stripe', 'Cash', 'UPI']).optional(),
    remarks: z.string().trim().max(1000).optional(),
  })
  .superRefine((value, ctx) => {
    if (Boolean(value.startDate) !== Boolean(value.endDate)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endDate'],
        message: 'A booking date range requires both startDate and endDate',
      });
    } else if (value.startDate && value.endDate) {
      if (value.startDate > value.endDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['endDate'],
          message: 'The end date must be on or after the start date',
        });
      }
      if (
        value.bookingDate < value.startDate ||
        value.bookingDate > value.endDate
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['bookingDate'],
          message: 'The booking date must fall within the selected date range',
        });
      }
    }

    const preference =
      value.schedulingPreference ?? (value.bookingTime ? 'Fixed' : 'Any');
    if (preference === 'Window') {
      if (!value.preferredTimeStart || !value.preferredTimeEnd) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['preferredTimeEnd'],
          message: 'A preferred start and end time are required for a time window',
        });
      } else if (value.preferredTimeStart >= value.preferredTimeEnd) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['preferredTimeEnd'],
          message: 'The preferred end time must be after the start time',
        });
      }
      if (value.bookingTime) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['bookingTime'],
          message: 'Do not send a fixed booking time with a flexible time window',
        });
      }
    } else if (preference === 'Fixed') {
      const fixedTime = value.preferredTimeStart ?? value.bookingTime;
      if (!fixedTime) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['preferredTimeStart'],
          message: 'A preferred start time is required for a fixed-time booking',
        });
      }
      if (value.bookingTime && value.preferredTimeStart && value.bookingTime !== value.preferredTimeStart) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['bookingTime'],
          message: 'bookingTime must match the fixed preferred start time',
        });
      }
      if (value.preferredTimeEnd) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['preferredTimeEnd'],
          message: 'A fixed-time booking cannot include an end time',
        });
      }
    } else if (value.preferredTimeStart || value.preferredTimeEnd) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['schedulingPreference'],
        message: 'Time-window values require Window or Fixed scheduling',
      });
    } else if (preference === 'Any' && value.bookingTime) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['bookingTime'],
        message: 'Do not send a fixed booking time with Any scheduling',
      });
    }

    if (value.paymentType === 'Membership' && !value.membershipId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['membershipId'],
        message: 'membershipId is required for membership bookings',
      });
    }

    if (value.paymentType === 'Individual' && value.membershipId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['membershipId'],
        message: 'Do not send membershipId for individual bookings',
      });
    }

    if (value.paymentType === 'Membership' && value.paymentMethod) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['paymentMethod'],
        message: 'Payment method is not used for membership bookings',
      });
    }
  });

export type CreateBookingPayload = z.infer<typeof createBody>;

export const createBookingValidationSchema = z.object({
  body: createBody,
});

export const createBookingsBatchValidationSchema = z.object({
  body: z.object({
    bookings: z.array(createBody).min(1).max(1),
  }),
});

export const updateBookingStatusValidationSchema = z.object({
  body: z.object({
    status: z.enum([
      'Pending',
      'Confirmed',
      'InProgress',
      'Completed',
      'Cancelled',
    ]),
    paymentStatus: z.enum(['Pending', 'Paid', 'Failed', 'Refunded']).optional(),
    remarks: z.string().trim().max(1000).optional(),
  }),
});

export const updateBookingValidationSchema = z.object({
  body: z.object({
    bookingDate: z.coerce.date().optional(),
    bookingTime: z
      .string()
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/)
      .optional(),
    slotId: objectId.optional(),
    remarks: z.string().trim().max(1000).optional(),
  }),
});

export const bookingReviewValidationSchema = z.object({
  body: z.object({
    rating: z.number().int().min(1).max(5),
    review: z.string().trim().max(1000).optional(),
  }),
});

export const customerSatisfactionValidationSchema = z.object({
  params: z.object({ id: objectId }),
  body: z
    .object({
      status: z.enum(['Satisfied', 'NeedsFollowUp']),
      note: z.string().trim().max(1000).optional(),
    })
    .strict(),
});

export const customerCompletionCodeValidationSchema = z.object({
  params: z.object({ id: objectId }),
  body: z.object({}).strict().optional(),
});

export const customerNoShowReviewValidationSchema = z.object({
  params: z.object({ id: objectId }),
  body: z
    .object({
      decision: z.enum(['confirm', 'clear']),
      note: z.string().trim().min(3).max(500),
    })
    .strict(),
});

export const createMonthlyBookingReminderValidationSchema = z.object({
  body: z.object({
    bookingId: objectId,
    endDate: z.coerce.date(),
  }),
});

export const assignWorkerValidationSchema = z.object({
  body: z.object({
    workerId: objectId,
  }),
});

export const createBookingScheduleOfferValidationSchema = z.object({
  params: z.object({ id: objectId }),
  body: z
    .object({
      bookingDate: z.coerce.date(),
      bookingTime: time,
      reason: z.string().trim().min(3).max(500),
    })
    .strict(),
});

export const respondToBookingScheduleOfferValidationSchema = z.object({
  params: z.object({ id: objectId }),
  body: z
    .object({
      decision: z.enum(['accept', 'decline']),
    })
    .strict(),
});

export const createComplimentaryBookingValidationSchema = z.object({
  body: z
    .object({
      membershipId: objectId,
      complimentaryServiceId: objectId,
      bookingDate: z.coerce.date(),
      bookingTime: z
        .string()
        .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be HH:mm'),
      remarks: z.string().trim().max(1000).optional(),
    })
    .strict(),
});

export const grantMembershipWashRecoveryValidationSchema = z.object({
  body: z
    .object({
      bookingDate: z.coerce.date(),
      bookingTime: z
        .string()
        .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be HH:mm'),
      reason: z.string().trim().min(3).max(500),
    })
    .strict(),
});

const dateKey = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD.');

const calendarDateKey = dateKey.refine((value) => {
  const parsedDate = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(parsedDate.getTime()) &&
    parsedDate.toISOString().slice(0, 10) === value
  );
}, 'Date must be a valid calendar date.');

export const assignMembershipWorkerRangeValidationSchema = z.object({
  params: z.object({ membershipId: objectId }),
  body: z
    .object({
      workerId: objectId,
      startDate: calendarDateKey,
      endDate: calendarDateKey,
    })
    .strict()
    .refine(({ startDate, endDate }) => startDate <= endDate, {
      message: 'End date must be on or after start date.',
      path: ['endDate'],
    }),
});

export const assignWorkerRangeValidationSchema = z.object({
  body: z
    .object({
      bookingIds: z.array(objectId).min(1).max(500),
      workerId: objectId,
      startDate: calendarDateKey,
      endDate: calendarDateKey,
    })
    .strict()
    .superRefine(({ bookingIds, startDate, endDate }, ctx) => {
      if (startDate > endDate) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['endDate'],
          message: 'End date must be on or after start date.',
        });
      }
      if (new Set(bookingIds).size !== bookingIds.length) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['bookingIds'],
          message: 'Booking IDs must be unique.',
        });
      }
    }),
});

export const bookingWorkerRosterValidationSchema = z.object({
  params: z.object({ id: objectId }),
  query: z
    .object({
      crossSociety: z.enum(['true', 'false']).optional(),
    })
    .optional(),
});

export const customerAvailabilityValidationSchema = z.object({
  query: z
    .object({
      societyId: objectId,
      serviceId: objectId,
      from: dateKey,
      to: dateKey,
    })
    .refine(
      ({ from, to }) =>
        new Date(`${from}T00:00:00.000Z`) <= new Date(`${to}T00:00:00.000Z`) &&
        new Date(`${to}T00:00:00.000Z`).getTime() -
          new Date(`${from}T00:00:00.000Z`).getTime() <=
          30 * 86_400_000,
      { message: 'Choose a date range of at most 31 days.' },
    ),
});

export const autoAssignBookingsValidationSchema = z.object({
  body: z
    .object({
      from: dateKey,
      to: dateKey,
      societyId: objectId.optional(),
    })
    .refine(
      ({ from, to }) =>
        new Date(`${from}T00:00:00.000Z`) <= new Date(`${to}T00:00:00.000Z`) &&
        new Date(`${to}T00:00:00.000Z`).getTime() -
          new Date(`${from}T00:00:00.000Z`).getTime() <=
          30 * 86_400_000,
      { message: 'Choose a date range of at most 31 days.' },
    ),
});
