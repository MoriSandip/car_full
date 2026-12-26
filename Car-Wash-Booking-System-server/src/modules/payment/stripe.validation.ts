import { z } from 'zod';

const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid MongoDB ID');
const dateKey = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, 'Invalid date');

export const bookingCheckoutValidationSchema = z.object({
  body: z.object({ bookingId: objectId }),
});

export const bookingBatchCheckoutValidationSchema = z.object({
  body: z.object({
    bookingIds: z
      .array(objectId)
      .min(1)
      .max(31)
      .superRefine((bookingIds, context) => {
        if (new Set(bookingIds).size !== bookingIds.length) {
          context.addIssue({
            code: 'custom',
            message: 'Booking IDs must be unique.',
          });
        }
      }),
  }),
});

export const bookingReceiptValidationSchema = z.object({
  params: z.object({ bookingId: objectId }),
});

export const membershipCheckoutValidationSchema = z.object({
  body: z.object({
    membershipId: objectId,
    checkoutMethod: z.enum(['Stripe', 'UPI']).optional(),
  }),
});

export const walletRechargeValidationSchema = z.object({
  body: z.object({ amount: z.coerce.number().finite().min(100).max(50000) }),
});

export const walletRedemptionValidationSchema = z.object({
  body: z.object({
    points: z.coerce.number().int().positive(),
    requestId: z.string().regex(/^[\w.-]{8,100}$/),
  }),
});

export const walletListValidationSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
  }),
});

export const confirmCheckoutValidationSchema = z.object({
  body: z.object({ sessionId: z.string().min(1).max(255) }),
});

export const offlineBookingPaymentValidationSchema = z.object({
  params: z.object({ bookingId: objectId }),
  body: z.object({
    method: z.enum(['Cash', 'UPI']),
    reference: z.string().trim().max(120).optional(),
  }),
});

export const offlineMembershipPaymentValidationSchema = z.object({
  params: z.object({ membershipId: objectId }),
  body: z.object({
    method: z.enum(['Cash', 'UPI']),
    reference: z.string().trim().max(120).optional(),
  }),
});

export const paymentListValidationSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    status: z.enum(['Pending', 'Paid', 'Failed', 'Refunded']).optional(),
    provider: z.enum(['Stripe', 'Cash', 'UPI', 'Wallet']).optional(),
    sortBy: z.enum([
      'createdAt',
      'customer',
      'purpose',
      'serviceName',
      'amount',
      'refundedAmount',
      'provider',
      'status',
      'refundRequestStatus',
      'reference',
      'refundReference',
    ]).optional(),
    sortOrder: z.enum(['asc', 'desc']).optional(),
  }),
});

export const customerPaymentListValidationSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    status: z.enum(['Pending', 'Paid', 'Failed', 'Refunded']).optional(),
    provider: z.enum(['Stripe', 'Cash', 'UPI', 'Wallet']).optional(),
    from: dateKey.optional(),
    to: dateKey.optional(),
    sortBy: z.enum([
      'createdAt',
      'purpose',
      'serviceName',
      'scheduleDate',
      'scheduleEndDate',
      'scheduleTime',
      'provider',
      'amount',
      'refundedAmount',
      'status',
      'refundRequestStatus',
      'refundRequestDecisionReason',
      'reference',
      'collector',
    ]).optional(),
    sortOrder: z.enum(['asc', 'desc']).optional(),
  }).refine(
    ({ from, to }) => !from || !to || from <= to,
    { message: 'The start date must be on or before the end date' },
  ),
});

export const cashCollectionListValidationSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    status: z.enum(['NotRecorded', 'Received', 'NotReceived']).optional(),
    from: dateKey.optional(),
    to: dateKey.optional(),
    sortBy: z.enum([
      'bookingDate',
      'bookingTime',
      'customer',
      'customerPhone',
      'serviceNameSnapshot',
      'car',
      'worker',
      'collector',
      'cashCollectionReportedStatus',
      'cashCollectionReportedAt',
      'cashCollectionUpdatedAt',
      'amountPayable',
      'cashCollectionStatus',
      'paymentStatus',
      'cashSettlementStatus',
      'cashSettlementNote',
      'cashSettlementReference',
      'cashSettlementUpdatedAt',
      'settlementReviewer',
    ]).optional(),
    sortOrder: z.enum(['asc', 'desc']).optional(),
  }).refine(
    ({ from, to }) => !from || !to || from <= to,
    { message: 'The start date must be on or before the end date' },
  ),
});

export const cashSettlementValidationSchema = z.object({
  params: z.object({ bookingId: objectId }),
  body: z.object({
    status: z.enum(['Verified', 'Disputed']),
    note: z.string().trim().min(3).max(500),
    reference: z.string().trim().max(120).optional(),
  }),
});

export const refundPaymentValidationSchema = z.object({
  params: z.object({ transactionId: objectId }),
  body: z.object({
    reason: z.string().trim().min(3).max(500),
    refundReference: z.string().trim().max(120).optional(),
    amount: z.number().finite().positive().optional(),
  }),
});

export const refundRequestValidationSchema = z.object({
  params: z.object({ transactionId: objectId }),
  body: z.object({
    reason: z.string().trim().min(3).max(500),
  }),
});

export const refundRequestDecisionValidationSchema = z.object({
  params: z.object({ transactionId: objectId }),
  body: z.object({
    reason: z.string().trim().min(3).max(500),
  }),
});
