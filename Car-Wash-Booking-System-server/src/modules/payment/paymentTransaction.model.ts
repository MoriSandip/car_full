import { model, Schema, Types } from 'mongoose';
import { applyTenantScope } from '../../app/tenancy/tenantContext';

export type TPaymentTransactionStatus =
  | 'Pending'
  | 'Paid'
  | 'Failed'
  | 'Refunded';

export type TPaymentTransactionPurpose = 'Booking' | 'Membership' | 'WalletRecharge';
export type TRefundRequestStatus = 'Pending' | 'Approved' | 'Rejected';

export interface IPaymentTransaction {
  bookingId?: Types.ObjectId;
  bookingCheckoutBatchId?: Types.ObjectId;
  membershipId?: Types.ObjectId;
  customerId?: Types.ObjectId;
  purpose?: TPaymentTransactionPurpose;
  amount: number;
  currency: 'inr';
  provider: 'Stripe' | 'Cash' | 'UPI' | 'Wallet';
  status: TPaymentTransactionStatus;
  checkoutLockKey?: string;
  stripeSessionId?: string;
  stripePaymentIntentId?: string;
  reference?: string;
  recordedBy?: Types.ObjectId;
  recordedByWorker?: Types.ObjectId;
  verifiedAt?: Date;
  refundedAt?: Date;
  refundedAmount?: number;
  refundReference?: string;
  refundReason?: string;
  refundedBy?: Types.ObjectId;
  refundHistory?: Array<{
    amount: number;
    reference: string;
    reason: string;
    refundedBy?: Types.ObjectId;
    createdAt: Date;
  }>;
  refundAttempt?: {
    idempotencyKey: string;
    amount: number;
    totalRefundedAmount: number;
    reason: string;
    reference?: string;
    refundedBy: Types.ObjectId;
    createdAt: Date;
  };
  refundRequestStatus?: TRefundRequestStatus;
  refundRequestedAt?: Date;
  refundRequestReason?: string;
  refundRequestDecisionReason?: string;
  refundRequestReviewedAt?: Date;
  refundRequestReviewedBy?: Types.ObjectId;
  isDeleted?: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

const paymentTransactionSchema = new Schema<IPaymentTransaction>(
  {
    bookingId: {
      type: Schema.Types.ObjectId,
      ref: 'NewBooking',
      index: true,
    },
    bookingCheckoutBatchId: {
      type: Schema.Types.ObjectId,
      ref: 'BookingCheckoutBatch',
      index: true,
      select: false,
    },
    membershipId: {
      type: Schema.Types.ObjectId,
      ref: 'Membership',
      index: true,
    },
    customerId: {
      type: Schema.Types.ObjectId,
      ref: 'Customer',
      index: true,
    },
    purpose: {
      type: String,
      enum: ['Booking', 'Membership', 'WalletRecharge'],
    },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, enum: ['inr'], required: true, default: 'inr' },
    provider: {
      type: String,
      enum: ['Stripe', 'Cash', 'UPI', 'Wallet'],
      required: true,
    },
    status: {
      type: String,
      enum: ['Pending', 'Paid', 'Failed', 'Refunded'],
      required: true,
      default: 'Pending',
      index: true,
    },
    checkoutLockKey: { type: String, unique: true, sparse: true },
    stripeSessionId: { type: String, sparse: true, unique: true },
    stripePaymentIntentId: { type: String },
    reference: { type: String, trim: true, maxlength: 120 },
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    recordedByWorker: { type: Schema.Types.ObjectId, ref: 'Worker' },
    verifiedAt: { type: Date },
    refundedAt: { type: Date },
    refundedAmount: { type: Number, min: 0, default: 0 },
    refundReference: { type: String, trim: true, maxlength: 120 },
    refundReason: { type: String, trim: true, maxlength: 500 },
    refundedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    refundHistory: {
      type: [
        new Schema(
          {
            amount: { type: Number, required: true, min: 0.01 },
            reference: { type: String, required: true, trim: true, maxlength: 120 },
            reason: { type: String, required: true, trim: true, maxlength: 500 },
            refundedBy: { type: Schema.Types.ObjectId, ref: 'User' },
            createdAt: { type: Date, required: true, default: Date.now },
          },
          { _id: false },
        ),
      ],
      default: [],
    },
    refundAttempt: {
      type: new Schema(
        {
          idempotencyKey: { type: String, required: true },
          amount: { type: Number, required: true, min: 0.01 },
          totalRefundedAmount: { type: Number, required: true, min: 0.01 },
          reason: { type: String, required: true, trim: true, maxlength: 500 },
          reference: { type: String, trim: true, maxlength: 120 },
          refundedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
          createdAt: { type: Date, required: true, default: Date.now },
        },
        { _id: false },
      ),
      default: undefined,
    },
    refundRequestStatus: {
      type: String,
      enum: ['Pending', 'Approved', 'Rejected'],
      default: null,
      index: true,
    },
    refundRequestedAt: { type: Date },
    refundRequestReason: { type: String, trim: true, maxlength: 500 },
    refundRequestDecisionReason: { type: String, trim: true, maxlength: 500 },
    refundRequestReviewedAt: { type: Date },
    refundRequestReviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    isDeleted: { type: Boolean, default: false, index: true },
  },
  { timestamps: true },
);

paymentTransactionSchema.pre('validate', function (next) {
  const purpose =
    this.purpose ??
    (this.bookingId ? 'Booking' : this.membershipId ? 'Membership' : 'WalletRecharge');
  this.purpose = purpose;
  const hasBooking = Boolean(this.bookingId);
  const hasMembership = Boolean(this.membershipId);
  if (
    (purpose === 'Booking' && (!hasBooking || hasMembership)) ||
    (purpose === 'Membership' && (hasBooking || !hasMembership)) ||
    (purpose === 'WalletRecharge' && (hasBooking || hasMembership || !this.customerId))
  ) {
    next(new Error('Payment transaction purpose does not match its payment target'));
    return;
  }
  next();
});

paymentTransactionSchema.index({ bookingId: 1, createdAt: -1 });
paymentTransactionSchema.index({ membershipId: 1, createdAt: -1 });
paymentTransactionSchema.index({ recordedByWorker: 1, provider: 1, createdAt: -1 });

applyTenantScope(paymentTransactionSchema);

export const PaymentTransaction = model<IPaymentTransaction>(
  'PaymentTransaction',
  paymentTransactionSchema,
);
