import { model, Schema, Types } from 'mongoose';
import { applyTenantScope } from '../../app/tenancy/tenantContext';

export type TWalletTransactionType =
  | 'Recharge'
  | 'BookingPayment'
  | 'ReferralReward'
  | 'LoyaltyEarn'
  | 'LoyaltyRedemption'
  | 'Refund';

export interface ICustomerWallet {
  customerId: Types.ObjectId;
  balance: number;
  loyaltyPoints: number;
}

export interface IWalletTransaction {
  customerId: Types.ObjectId;
  type: TWalletTransactionType;
  balanceChange: number;
  pointsChange: number;
  balanceAfter: number;
  pointsAfter: number;
  description: string;
  idempotencyKey: string;
  bookingId?: Types.ObjectId;
  paymentTransactionId?: Types.ObjectId;
  createdAt?: Date;
}

const walletSchema = new Schema<ICustomerWallet>(
  {
    customerId: {
      type: Schema.Types.ObjectId,
      ref: 'Customer',
      required: true,
      unique: true,
      index: true,
    },
    balance: { type: Number, required: true, min: 0, default: 0 },
    loyaltyPoints: { type: Number, required: true, min: 0, default: 0 },
  },
  { timestamps: true, versionKey: false },
);

const walletTransactionSchema = new Schema<IWalletTransaction>(
  {
    customerId: {
      type: Schema.Types.ObjectId,
      ref: 'Customer',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: [
        'Recharge',
        'BookingPayment',
        'ReferralReward',
        'LoyaltyEarn',
        'LoyaltyRedemption',
        'Refund',
      ],
      required: true,
    },
    balanceChange: { type: Number, required: true },
    pointsChange: { type: Number, required: true },
    balanceAfter: { type: Number, required: true, min: 0 },
    pointsAfter: { type: Number, required: true, min: 0 },
    description: { type: String, required: true, trim: true, maxlength: 200 },
    idempotencyKey: { type: String, required: true, unique: true },
    bookingId: { type: Schema.Types.ObjectId, ref: 'NewBooking', index: true },
    paymentTransactionId: {
      type: Schema.Types.ObjectId,
      ref: 'PaymentTransaction',
      index: true,
    },
  },
  { timestamps: true, versionKey: false },
);

walletTransactionSchema.index({ customerId: 1, createdAt: -1 });

applyTenantScope(walletSchema, { disableSocietyScope: true });
applyTenantScope(walletTransactionSchema, { disableSocietyScope: true });

export const CustomerWallet = model<ICustomerWallet>(
  'CustomerWallet',
  walletSchema,
);
export const WalletTransaction = model<IWalletTransaction>(
  'WalletTransaction',
  walletTransactionSchema,
);
