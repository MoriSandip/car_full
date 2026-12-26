import {model, Schema, Types} from 'mongoose';
import {applyTenantScope} from '../../app/tenancy/tenantContext';

export type TBookingCheckoutBatchStatus =
  | 'Pending'
  | 'Paid'
  | 'Failed'
  | 'Refunded';

export interface IBookingCheckoutBatch {
  societyId: Types.ObjectId;
  customerId: Types.ObjectId;
  bookingIds: Types.ObjectId[];
  amount: number;
  currency: 'inr';
  checkoutMethod: 'Stripe' | 'UPI';
  status: TBookingCheckoutBatchStatus;
  checkoutLockKey?: string;
  stripeSessionId?: string;
  stripePaymentIntentId?: string;
  createdAt?: Date;
  updatedAt?: Date;
}

const bookingCheckoutBatchSchema = new Schema<IBookingCheckoutBatch>(
  {
    societyId: {
      type: Schema.Types.ObjectId,
      ref: 'Society',
      required: true,
      index: true,
    },
    customerId: {
      type: Schema.Types.ObjectId,
      ref: 'Customer',
      required: true,
      index: true,
    },
    bookingIds: {
      type: [{type: Schema.Types.ObjectId, ref: 'NewBooking'}],
      required: true,
    },
    amount: {type: Number, required: true, min: 0.01},
    currency: {type: String, enum: ['inr'], required: true, default: 'inr'},
    checkoutMethod: {type: String, enum: ['Stripe', 'UPI'], required: true},
    status: {
      type: String,
      enum: ['Pending', 'Paid', 'Failed', 'Refunded'],
      required: true,
      default: 'Pending',
      index: true,
    },
    checkoutLockKey: {type: String, unique: true, sparse: true},
    stripeSessionId: {type: String, unique: true, sparse: true},
    stripePaymentIntentId: {type: String, index: true},
  },
  {timestamps: true},
);

bookingCheckoutBatchSchema.index({bookingIds: 1, status: 1});
applyTenantScope(bookingCheckoutBatchSchema);

export const BookingCheckoutBatch = model<IBookingCheckoutBatch>(
  'BookingCheckoutBatch',
  bookingCheckoutBatchSchema,
);
