import mongoose, { ClientSession, Types } from 'mongoose';
import AppError from '../../app/errors/AppError';
import Booking from '../Booking/booking.model';
import Referral from '../Offer/referral.model';
import { PaymentTransaction } from './paymentTransaction.model';
import {
  CustomerWallet,
  IWalletTransaction,
  TWalletTransactionType,
  WalletTransaction,
} from './wallet.model';
import { loyaltyPointsForPayment } from './wallet.utils';

type WalletMutation = {
  type: TWalletTransactionType;
  balanceChange: number;
  pointsChange: number;
  description: string;
  idempotencyKey: string;
  allowNegativeBalance?: boolean;
  bookingId?: Types.ObjectId;
  paymentTransactionId?: Types.ObjectId;
};

const withTransaction = async <T>(
  // The callback receives the session at runtime; no-unused-vars misreads this type-only parameter.
  // eslint-disable-next-line no-unused-vars
  operation: (_session: ClientSession) => Promise<T>,
): Promise<T> => {
  const session = await mongoose.startSession();
  let result!: T;
  try {
    await session.withTransaction(async () => {
      result = await operation(session);
    });
    return result;
  } finally {
    await session.endSession();
  }
};

const ensureWallet = async (customerId: Types.ObjectId, session: ClientSession) =>
  CustomerWallet.findOneAndUpdate(
    { customerId },
    { $setOnInsert: { customerId, balance: 0, loyaltyPoints: 0 } },
    { new: true, upsert: true, setDefaultsOnInsert: true, session },
  );

const mutateWallet = async (
  customerId: Types.ObjectId,
  mutation: WalletMutation,
  session: ClientSession,
): Promise<IWalletTransaction> => {
  const { allowNegativeBalance, ...ledgerMutation } = mutation;
  const existing = await WalletTransaction.findOne({
    idempotencyKey: mutation.idempotencyKey,
  }).session(session);
  if (existing) return existing;

  await ensureWallet(customerId, session);
  const filter: Record<string, unknown> = { customerId };
  if (mutation.balanceChange < 0 && !allowNegativeBalance) {
    filter.balance = { $gte: -mutation.balanceChange };
  }
  if (mutation.pointsChange < 0) {
    filter.loyaltyPoints = { $gte: -mutation.pointsChange };
  }
  const wallet = await CustomerWallet.findOneAndUpdate(
    filter,
    {
      $inc: {
        balance: mutation.balanceChange,
        loyaltyPoints: mutation.pointsChange,
      },
    },
    { new: true, session, runValidators: true },
  );
  if (!wallet) {
    throw new AppError(409, 'Wallet or loyalty point balance is insufficient.');
  }
  const [record] = await WalletTransaction.create(
    [
      {
        customerId,
        ...ledgerMutation,
        balanceAfter: wallet.balance,
        pointsAfter: wallet.loyaltyPoints,
      },
    ],
    { session },
  );
  return record;
};

const applyPaymentRewardsInSession = async (
  transactionId: Types.ObjectId,
  session: ClientSession,
) => {
  const payment = await PaymentTransaction.findById(transactionId).session(session);
  if (!payment || payment.status !== 'Paid' || !payment.customerId) return;
  const purpose =
    payment.purpose ??
    (payment.bookingId ? 'Booking' : payment.membershipId ? 'Membership' : 'WalletRecharge');
  if (purpose === 'WalletRecharge') return;

  const points = loyaltyPointsForPayment(payment.amount);
  if (points > 0) {
    await mutateWallet(
      payment.customerId,
      {
        type: 'LoyaltyEarn',
        balanceChange: 0,
        pointsChange: points,
        description: `Earned ${points} loyalty point${points === 1 ? '' : 's'} from a paid ${purpose.toLowerCase()}.`,
        idempotencyKey: `payment:${payment._id}:loyalty`,
        ...(payment.bookingId ? { bookingId: payment.bookingId } : {}),
        paymentTransactionId: payment._id,
      },
      session,
    );
  }

  if (purpose !== 'Membership' || !payment.membershipId) return;
  const referral = await Referral.findOneAndUpdate(
    {
      membershipId: payment.membershipId,
      status: 'Pending',
      referrerId: { $ne: payment.customerId },
    },
    { $set: { status: 'Completed', completedAt: new Date() } },
    { new: true, session },
  );
  if (referral) {
    const reward = Number(referral.rewardAmount || 100);
    if (reward > 0) {
      await mutateWallet(
        referral.referrerId,
        {
          type: 'ReferralReward',
          balanceChange: reward,
          pointsChange: 0,
          description: 'Referral reward for a completed membership payment.',
          idempotencyKey: `referral:${referral._id}:reward`,
          paymentTransactionId: payment._id,
        },
        session,
      );
    }
  }
};

const getWallet = async (customerId: string, page = 1, limit = 20) => {
  if (!Types.ObjectId.isValid(customerId)) {
    throw new AppError(400, 'Invalid customer ID.');
  }
  const id = new Types.ObjectId(customerId);
  const wallet = await CustomerWallet.findOneAndUpdate(
    { customerId: id },
    { $setOnInsert: { customerId: id, balance: 0, loyaltyPoints: 0 } },
    { new: true, upsert: true, setDefaultsOnInsert: true },
  );
  const safePage = Math.max(1, Math.floor(page));
  const safeLimit = Math.min(100, Math.max(1, Math.floor(limit)));
  const [transactions, total] = await Promise.all([
    WalletTransaction.find({ customerId: id })
      .populate('bookingId', 'bookingDate bookingTime serviceNameSnapshot')
      .sort({ createdAt: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .lean(),
    WalletTransaction.countDocuments({ customerId: id }),
  ]);
  return {
    balance: wallet.balance,
    loyaltyPoints: wallet.loyaltyPoints,
    transactions,
    meta: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.ceil(total / safeLimit),
    },
  };
};

const redeemLoyaltyPoints = async (
  customerId: string,
  points: number,
  requestId: string,
) => {
  if (!Types.ObjectId.isValid(customerId)) {
    throw new AppError(400, 'Invalid customer ID.');
  }
  if (!Number.isInteger(points) || points < 1) {
    throw new AppError(400, 'Points to redeem must be a positive whole number.');
  }
  if (!/^[\w.-]{8,100}$/.test(requestId)) {
    throw new AppError(400, 'A valid redemption request ID is required.');
  }
  const customerObjectId = new Types.ObjectId(customerId);
  return withTransaction((session) =>
    mutateWallet(
      customerObjectId,
      {
        type: 'LoyaltyRedemption',
        balanceChange: points,
        pointsChange: -points,
        description: `Converted ${points} loyalty point${points === 1 ? '' : 's'} to wallet credit.`,
        idempotencyKey: `loyalty-redemption:${customerId}:${requestId}`,
      },
      session,
    ),
  );
};

const payBookingWithWallet = async (customerId: string, bookingId: string) => {
  if (!Types.ObjectId.isValid(customerId) || !Types.ObjectId.isValid(bookingId)) {
    throw new AppError(400, 'Invalid customer or booking ID.');
  }
  const customerObjectId = new Types.ObjectId(customerId);
  const bookingObjectId = new Types.ObjectId(bookingId);
  return withTransaction(async (session) => {
    const existing = await PaymentTransaction.findOne({
      bookingId: bookingObjectId,
      customerId: customerObjectId,
      provider: 'Wallet',
      status: 'Paid',
    }).session(session);
    if (existing) return Booking.findById(bookingObjectId).session(session);

    const booking = await Booking.findOne({
      _id: bookingObjectId,
      customerId: customerObjectId,
      paymentType: 'Individual',
      paymentMethod: { $ne: 'Cash' },
      paymentStatus: { $in: ['Pending', 'Failed'] },
      status: { $nin: ['Cancelled', 'Completed'] },
      isDeleted: false,
    }).session(session);
    if (!booking || booking.amountPayable <= 0) {
      throw new AppError(404, 'Payable booking not found.');
    }

    const [payment] = await PaymentTransaction.create(
      [
        {
          bookingId: booking._id,
          customerId: customerObjectId,
          amount: booking.amountPayable,
          currency: 'inr',
          provider: 'Wallet',
          status: 'Paid',
          purpose: 'Booking',
          verifiedAt: new Date(),
        },
      ],
      { session },
    );
    await mutateWallet(
      customerObjectId,
      {
        type: 'BookingPayment',
        balanceChange: -booking.amountPayable,
        pointsChange: 0,
        description: `Wallet payment for ${booking.serviceNameSnapshot}.`,
        idempotencyKey: `booking-payment:${booking._id}`,
        bookingId: booking._id,
        paymentTransactionId: payment._id,
      },
      session,
    );
    const updated = await Booking.findOneAndUpdate(
      {
        _id: booking._id,
        customerId: customerObjectId,
        paymentStatus: { $in: ['Pending', 'Failed'] },
        status: { $nin: ['Cancelled', 'Completed'] },
        isDeleted: false,
      },
      {
        $set: {
          paymentStatus: 'Paid',
          paymentMethod: 'Wallet',
          paymentReference: String(payment._id),
        },
      },
      { new: true, runValidators: true, session },
    );
    if (!updated) throw new AppError(409, 'Booking payment changed; refresh and try again.');
    await applyPaymentRewardsInSession(payment._id, session);
    return updated;
  });
};

const creditWalletRecharge = async (
  customerId: Types.ObjectId,
  paymentTransactionId: Types.ObjectId,
  amount: number,
  session: ClientSession,
) =>
  mutateWallet(
    customerId,
    {
      type: 'Recharge',
      balanceChange: amount,
      pointsChange: 0,
      description: 'Wallet recharge via Stripe.',
      idempotencyKey: `wallet-recharge:${paymentTransactionId}`,
      paymentTransactionId,
    },
    session,
  );

const applyWalletRechargePayment = async (
  customerId: Types.ObjectId,
  paymentTransactionId: Types.ObjectId,
  amount: number,
  paymentIntentId?: string,
) =>
  withTransaction(async (session) => {
    const payment = await PaymentTransaction.findOne({
      _id: paymentTransactionId,
      customerId,
      purpose: 'WalletRecharge',
      provider: 'Stripe',
      status: { $in: ['Pending', 'Failed', 'Paid'] },
    }).session(session);
    if (!payment) {
      throw new AppError(409, 'Wallet recharge payment cannot be applied.');
    }
    await creditWalletRecharge(customerId, paymentTransactionId, amount, session);
    if (payment.status !== 'Paid') {
      payment.status = 'Paid';
      payment.stripePaymentIntentId = paymentIntentId;
      payment.verifiedAt = new Date();
      payment.checkoutLockKey = undefined;
      await payment.save({ session });
    }
  });

const applyWalletRechargeRefund = async (
  paymentTransactionId: Types.ObjectId,
  refundAmount: number,
  totalRefundedAmount: number,
  refundReference: string,
) =>
  withTransaction(async (session) => {
    const payment = await PaymentTransaction.findOne({
      _id: paymentTransactionId,
      purpose: 'WalletRecharge',
      provider: 'Stripe',
      status: { $in: ['Paid', 'Refunded'] },
    }).session(session);
    if (!payment?.customerId) {
      throw new AppError(409, 'Wallet recharge refund cannot be applied.');
    }
    const alreadyRefundedAmount =
      payment.refundedAmount ??
      (payment.status === 'Refunded' ? payment.amount : 0);
    if (totalRefundedAmount <= alreadyRefundedAmount) return null;
    if (
      !Number.isFinite(refundAmount) ||
      refundAmount <= 0 ||
      Math.round((alreadyRefundedAmount + refundAmount) * 100) !==
        Math.round(totalRefundedAmount * 100) ||
      totalRefundedAmount > payment.amount
    ) {
      throw new AppError(400, 'Wallet recharge refund amount is invalid.');
    }

    await mutateWallet(
      payment.customerId,
      {
        type: 'Refund',
        balanceChange: -refundAmount,
        pointsChange: 0,
        description: `Wallet top-up refund of INR ${refundAmount} via Stripe.`,
        idempotencyKey: `wallet-recharge-refund:${payment._id}:${Math.round(totalRefundedAmount * 100)}`,
        allowNegativeBalance: true,
        paymentTransactionId: payment._id,
      },
      session,
    );
    const fullyRefunded =
      Math.round(totalRefundedAmount * 100) >=
      Math.round(payment.amount * 100);
    payment.status = fullyRefunded ? 'Refunded' : 'Paid';
    payment.refundedAt = new Date();
    payment.refundedAmount = totalRefundedAmount;
    payment.refundReference = refundReference;
    payment.refundReason = 'Refund recorded through Stripe';
    payment.refundHistory ??= [];
    payment.refundHistory.push({
      amount: refundAmount,
      reference: refundReference,
      reason: payment.refundReason,
      createdAt: new Date(),
    });
    await payment.save({ session });
    return {
      customerId: payment.customerId,
      amount: refundAmount,
      totalRefundedAmount,
    };
  });

const refundWalletPayment = async (
  paymentTransactionId: Types.ObjectId,
  refundAmount?: number,
  cumulativeRefundedAmount?: number,
) =>
  withTransaction(async (session) => {
    const payment = await PaymentTransaction.findById(paymentTransactionId).session(session);
    if (!payment || payment.provider !== 'Wallet' || !payment.bookingId || !payment.customerId) {
      throw new AppError(400, 'This transaction is not a wallet booking payment.');
    }
    const amount = refundAmount ?? payment.amount;
    if (!Number.isFinite(amount) || amount <= 0 || amount > payment.amount) {
      throw new AppError(400, 'Wallet refund amount is invalid.');
    }
    const refundTotal = cumulativeRefundedAmount ?? amount;
    return mutateWallet(
      payment.customerId,
      {
        type: 'Refund',
        balanceChange: amount,
        pointsChange: 0,
        description: `Wallet refund of INR ${amount} for a booking payment.`,
        idempotencyKey: `wallet-refund:${payment._id}:${Math.round(refundTotal * 100)}`,
        bookingId: payment.bookingId,
        paymentTransactionId: payment._id,
      },
      session,
    );
  });

const applyPaymentRewards = async (paymentTransactionId: Types.ObjectId) =>
  withTransaction((session) =>
    applyPaymentRewardsInSession(paymentTransactionId, session),
  );

export const WalletService = {
  getWallet,
  redeemLoyaltyPoints,
  payBookingWithWallet,
  creditWalletRecharge,
  applyWalletRechargePayment,
  applyWalletRechargeRefund,
  refundWalletPayment,
  applyPaymentRewards,
};
