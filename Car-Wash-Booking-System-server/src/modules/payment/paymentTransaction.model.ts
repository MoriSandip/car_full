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
  membershipId?: Types.ObjectId;
  customerId?: Types.ObjectId;
  purpose?: TPaymentTransactionPurpose;
  amount: number;
  currency: 'inr';
  provider: 'Stripe' | 'Cash' | 'UPI' | 'Wallet';
  status: TPaymentTransactionStatus;
  stripeSessionId?: string;
  stripePaymentIntentId?: string;
  reference?: string;
  recordedBy?: Types.ObjectId;
  recordedByWorker?: Types.ObjectId;
  verifiedAt?: Date;
  refundedAt?: Date;
  refundReference?: string;
  refundReason?: string;
  refundedBy?: Types.ObjectId;
  refundRequestStatus?: TRefundRequestStatus;
  refundRequestedAt?: Date;
  refundRequestReason?: string;
  refundRequestDecisionReason?: string;
  refundRequestReviewedAt?: Date;
  refundRequestReviewedBy?: Types.ObjectId;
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
    stripeSessionId: { type: String, sparse: true, unique: true },
    stripePaymentIntentId: { type: String },
    reference: { type: String, trim: true, maxlength: 120 },
    recordedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    recordedByWorker: { type: Schema.Types.ObjectId, ref: 'Worker' },
    verifiedAt: { type: Date },
    refundedAt: { type: Date },
    refundReference: { type: String, trim: true, maxlength: 120 },
    refundReason: { type: String, trim: true, maxlength: 500 },
    refundedBy: { type: Schema.Types.ObjectId, ref: 'User' },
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
