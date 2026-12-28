import Stripe from 'stripe';
import {createHash} from 'node:crypto';
import { Types } from 'mongoose';
import config from '../../app/config';
import Booking from '../Booking/booking.model';
import { BookingService } from '../Booking/booking.service';
import { Customer } from '../Customer/customer.model';
import Membership from '../Membership/membership.model';
import { Car } from '../Car/car.model';
import { Slot } from '../slots/slots.model';
import { PaymentTransaction } from './paymentTransaction.model';
import {BookingCheckoutBatch} from './bookingCheckoutBatch.model';
import { NotificationService } from '../Notification/notification.service';
import jwt from 'jsonwebtoken';
import { createCashReceiptPdf } from './cashReceiptPdf';
import AppError from '../../app/errors/AppError';
import { currentTenantContext } from '../../app/tenancy/tenantContext';
import { WalletService } from './wallet.service';
import { isValidRechargeAmount } from './wallet.utils';
import { OfferServices } from '../Offer/offer.service';
import { Worker } from '../Worker/worker.model';
import { User } from '../Auth/auth.model';

const stripeClient = () => {
  if (!config.stripe_secret_key) {
    throw new Error('Stripe is not configured. Set STRIPE_SECRET_KEY.');
  }
  return new Stripe(config.stripe_secret_key);
};

const appUrl = () => {
  if (!config.app_base_url) {
    throw new Error('Payment return URL is not configured. Set APP_BASE_URL.');
  }
  return config.app_base_url.replace(/\/+$/, '');
};

const readStringField = (value: unknown, key: string) => {
  if (!value || typeof value !== 'object') return undefined;
  const field = (value as Record<string, unknown>)[key];
  return typeof field === 'string' ? field : undefined;
};

const stripeCheckoutMethod = (
  method: 'Stripe' | 'UPI',
): Stripe.Checkout.SessionCreateParams.PaymentMethodType =>
  method === 'UPI'
    // Stripe Checkout supports UPI, but the installed SDK union predates it.
    ? ('upi' as unknown as Stripe.Checkout.SessionCreateParams.PaymentMethodType)
    : 'card';

type TCheckoutResult = {
  url: string | null;
  sessionId: string;
  alreadyPaid?: boolean;
};

const isDuplicateKeyError = (error: unknown) =>
  typeof error === 'object' &&
  error !== null &&
  'code' in error &&
  error.code === 11000;

const createPendingStripeTransaction = async (
  payload: Record<string, unknown>,
) => {
  try {
    return await PaymentTransaction.create(payload);
  } catch (error) {
    if (isDuplicateKeyError(error)) {
      throw new AppError(
        409,
        'A checkout for this payment is already being prepared. Retry shortly.',
      );
    }
    throw error;
  }
};

const resolveExistingCheckout = async (
  transaction: InstanceType<typeof PaymentTransaction>,
  stripe: Stripe,
  customerId: string,
  checkoutMethod?: 'Stripe' | 'UPI',
): Promise<TCheckoutResult | null> => {
  if (!transaction.stripeSessionId) return null;
  const session = await stripe.checkout.sessions.retrieve(
    transaction.stripeSessionId,
  );
  if (session.status === 'open' && session.url) {
    if (
      checkoutMethod &&
      session.metadata?.checkoutMethod &&
      session.metadata.checkoutMethod !== checkoutMethod
    ) {
      throw new AppError(
        409,
        'An open checkout already exists with a different payment method.',
      );
    }
    return { url: session.url, sessionId: session.id };
  }
  if (session.status === 'expired') {
    transaction.status = 'Failed';
    transaction.checkoutLockKey = undefined;
    await transaction.save();
    return null;
  }
  if (session.status === 'complete' && session.payment_status === 'paid') {
    await applyPaidCheckoutSession(session, customerId);
    return { url: null, sessionId: session.id, alreadyPaid: true };
  }
  throw new AppError(
    409,
    'Payment is still being confirmed. Do not start another checkout; refresh your booking shortly.',
  );
};

const bookingCheckoutBatchReference = (batchId: Types.ObjectId | string) =>
  `booking-checkout-batch:${String(batchId)}`;

const releaseBookingCheckoutBatch = async (
  batch: InstanceType<typeof BookingCheckoutBatch>,
) => {
  batch.status = 'Failed';
  batch.checkoutLockKey = undefined;
  await batch.save();
  await PaymentTransaction.updateMany(
    {
      bookingCheckoutBatchId: batch._id,
      status: 'Pending',
    },
    {
      $set: {status: 'Failed'},
      $unset: {checkoutLockKey: 1},
    },
  );
};

const resolveExistingBookingCheckoutBatch = async (
  batch: InstanceType<typeof BookingCheckoutBatch>,
  stripe: Stripe,
  customerId: string,
  checkoutMethod?: 'Stripe' | 'UPI',
): Promise<TCheckoutResult | null> => {
  if (!batch.stripeSessionId) {
    throw new AppError(
      409,
      'A range checkout is being prepared. Retry shortly.',
    );
  }
  const session = await stripe.checkout.sessions.retrieve(
    batch.stripeSessionId,
  );
  if (session.status === 'open' && session.url) {
    if (checkoutMethod && checkoutMethod !== batch.checkoutMethod) {
      throw new AppError(
        409,
        'An open checkout already exists with a different payment method.',
      );
    }
    return {url: session.url, sessionId: session.id};
  }
  if (session.status === 'expired') {
    await releaseBookingCheckoutBatch(batch);
    return null;
  }
  if (session.status === 'complete' && session.payment_status === 'paid') {
    await applyPaidCheckoutSession(session, customerId);
    return {url: null, sessionId: session.id, alreadyPaid: true};
  }
  throw new AppError(
    409,
    'Range payment is still being confirmed. Refresh your bookings shortly.',
  );
};

const refundDuplicateCheckout = async (
  transaction: InstanceType<typeof PaymentTransaction>,
  session: Stripe.Checkout.Session,
  reason: string,
) => {
  const paymentIntentId =
    typeof session.payment_intent === 'string'
      ? session.payment_intent
      : session.payment_intent?.id;
  if (!paymentIntentId) {
    throw new Error('Stripe payment intent is unavailable for duplicate refund');
  }
  const refund = await stripeClient().refunds.create(
    {
      payment_intent: paymentIntentId,
      reason: 'duplicate',
      metadata: {
        paymentTransactionId: String(transaction._id),
        reason,
      },
    },
    { idempotencyKey: `duplicate-refund-${transaction._id}` },
  );
  const updated = await PaymentTransaction.findOneAndUpdate(
    { _id: transaction._id, status: { $in: ['Pending', 'Failed'] } },
    {
      $set: {
        status: 'Refunded',
        stripePaymentIntentId: paymentIntentId,
        verifiedAt: new Date(),
        refundedAt: new Date(),
        refundReference: refund.id,
        refundReason: reason,
      },
      $unset: { checkoutLockKey: 1 },
    },
    { new: true, runValidators: true },
  );
  if (!updated) {
    const current = await PaymentTransaction.findById(transaction._id);
    if (current?.status === 'Refunded') return current;
    throw new AppError(409, 'Duplicate payment changed while being refunded.');
  }
  await NotificationService.sendCustomerPaymentEmail(
    transaction.customerId,
    'Duplicate payment refunded',
    `A duplicate INR ${transaction.amount} payment was refunded. Reference: ${refund.id}.`,
  );
  return updated;
};

const getSocietyPaymentFilter = async () => {
  const societyIds = currentTenantContext()?.societyIds;
  if (!societyIds) return undefined;
  const [bookingIds, membershipIds] = await Promise.all([
    Booking.distinct('_id', { societyId: { $in: societyIds } }),
    Membership.distinct('_id', { societyId: { $in: societyIds } }),
  ]);
  const walletCustomerIds = await Car.distinct('createdBy', {
    societyId: { $in: societyIds },
    createdByRole: 'CUSTOMER',
    isDeleted: false,
  });
  return {
    $or: [
      { bookingId: { $in: bookingIds } },
      { membershipId: { $in: membershipIds } },
      {
        purpose: 'WalletRecharge',
        customerId: { $in: walletCustomerIds },
      },
    ],
  };
};

const createBookingCheckout = async (
  customerId: string,
  bookingId: string,
): Promise<TCheckoutResult> => {
  if (!Types.ObjectId.isValid(customerId) || !Types.ObjectId.isValid(bookingId)) {
    throw new Error('Invalid customer or booking ID');
  }

  const booking = await Booking.findOne({
    _id: bookingId,
    customerId,
    paymentType: 'Individual',
    paymentMethod: { $ne: 'Cash' },
    paymentStatus: { $in: ['Pending', 'Failed'] },
    status: { $nin: ['Cancelled', 'Completed'] },
    isDeleted: false,
  });

  if (!booking || booking.amountPayable <= 0) {
    throw new Error('Payable booking not found');
  }
  const checkoutMethod = booking.paymentMethod === 'UPI' ? 'UPI' : 'Stripe';

  const customer = await Customer.findById(customerId).select('email');
  if (!customer) throw new Error('Customer not found');

  const stripe = stripeClient();
  const checkoutLockKey = `booking:${booking._id}`;
  const pendingBookingBatch = await BookingCheckoutBatch.findOne({
    customerId,
    bookingIds: booking._id,
    status: 'Pending',
  });
  if (pendingBookingBatch) {
    const checkout = await resolveExistingBookingCheckoutBatch(
      pendingBookingBatch,
      stripe,
      customerId,
      checkoutMethod,
    );
    if (checkout) return checkout;
  }

  const pendingTransactions = await PaymentTransaction.find({
    bookingId: booking._id,
    customerId,
    provider: 'Stripe',
    status: { $in: ['Pending', 'Failed'] },
    stripeSessionId: { $exists: true },
  }).sort({ createdAt: -1 });

  for (const transaction of pendingTransactions) {
    const checkout = await resolveExistingCheckout(
      transaction,
      stripe,
      customerId,
      checkoutMethod,
    );
    if (checkout) return checkout;
  }

  let transaction = await PaymentTransaction.findOne({
    checkoutLockKey,
    status: 'Pending',
  }).select('+bookingCheckoutBatchId');
  if (transaction?.bookingCheckoutBatchId) {
    const linkedBatch = await BookingCheckoutBatch.findOne({
      _id: transaction.bookingCheckoutBatchId,
      customerId,
      status: 'Pending',
    });
    if (linkedBatch) {
      const checkout = await resolveExistingBookingCheckoutBatch(
        linkedBatch,
        stripe,
        customerId,
        checkoutMethod,
      );
      if (checkout) return checkout;
    }
  }
  if (!transaction) {
    transaction = await createPendingStripeTransaction({
      bookingId: booking._id,
      customerId,
      amount: booking.amountPayable,
      currency: 'inr',
      provider: 'Stripe',
      status: 'Pending',
      checkoutLockKey,
    });
  }

  const session = await stripe.checkout.sessions.create(
    {
      mode: 'payment',
      customer_email: customer.email,
      client_reference_id: String(booking._id),
      metadata: {
        paymentTransactionId: String(transaction._id),
        bookingId: String(booking._id),
        customerId,
        checkoutMethod,
      },
      payment_method_types: [stripeCheckoutMethod(checkoutMethod)],
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: 'inr',
            unit_amount: Math.round(booking.amountPayable * 100),
            product_data: {
              name: booking.serviceNameSnapshot,
              description: `Car wash booking ${String(booking._id)}`,
            },
          },
        },
      ],
      success_url: `${appUrl()}/customer/bookings?payment=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appUrl()}/customer/bookings?payment=cancelled`,
    },
    { idempotencyKey: `booking-payment-${transaction._id}` },
  );

  transaction.stripeSessionId = session.id;
  await transaction.save();
  if (!session.url) throw new Error('Stripe did not return a checkout URL');
  return { url: session.url, sessionId: session.id };
};

const createBookingsCheckout = async (
  customerId: string,
  bookingIds: string[],
): Promise<TCheckoutResult> => {
  if (
    !Types.ObjectId.isValid(customerId) ||
    bookingIds.length === 0 ||
    bookingIds.length > 31 ||
    bookingIds.some(id => !Types.ObjectId.isValid(id)) ||
    new Set(bookingIds).size !== bookingIds.length
  ) {
    throw new AppError(400, 'Invalid booking IDs for range checkout.');
  }

  const normalizedIds = bookingIds
    .map(id => new Types.ObjectId(id))
    .sort((left, right) => String(left).localeCompare(String(right)));
  const checkoutLockKey = `booking-batch:${createHash('sha256')
    .update(`${customerId}:${bookingIds.map(String).sort().join(',')}`)
    .digest('hex')}`;
  const stripe = stripeClient();
  let batch = await BookingCheckoutBatch.findOne({checkoutLockKey});
  if (batch) {
    if (batch.status === 'Paid' && batch.stripeSessionId) {
      return {
        url: null,
        sessionId: batch.stripeSessionId,
        alreadyPaid: true,
      };
    }
    if (batch.status === 'Refunded') {
      throw new AppError(409, 'This range payment has been refunded.');
    }
    if (batch.status === 'Pending' && batch.stripeSessionId) {
      const checkout = await resolveExistingBookingCheckoutBatch(
        batch,
        stripe,
        customerId,
      );
      if (checkout) return checkout;
      batch = null;
    } else if (batch.status !== 'Pending') {
      batch = null;
    }
  }

  const bookings = await Booking.find({
    _id: {$in: normalizedIds},
    customerId,
    paymentType: 'Individual',
    paymentMethod: {$ne: 'Cash'},
    paymentStatus: {$in: ['Pending', 'Failed']},
    status: {$nin: ['Cancelled', 'Completed']},
    isDeleted: false,
  });
  if (
    bookings.length !== normalizedIds.length ||
    bookings.some(booking => booking.amountPayable <= 0)
  ) {
    throw new AppError(
      400,
      'Every selected booking must be payable by this customer.',
    );
  }

  const bookingMap = new Map(
    bookings.map(booking => [String(booking._id), booking]),
  );
  const orderedBookings = normalizedIds.map(id => bookingMap.get(String(id))!);
  const societyIds = new Set(
    orderedBookings.map(booking => String(booking.societyId)),
  );
  if (societyIds.size !== 1) {
    throw new AppError(
      400,
      'Bookings from multiple societies cannot share a checkout.',
    );
  }
  const checkoutMethods = new Set(
    orderedBookings.map(booking =>
      booking.paymentMethod === 'UPI' ? 'UPI' : 'Stripe',
    ),
  );
  if (checkoutMethods.size !== 1) {
    throw new AppError(
      400,
      'Bookings with different payment methods cannot share a checkout.',
    );
  }
  const checkoutMethod = Array.from(checkoutMethods)[0] as 'Stripe' | 'UPI';
  const amountInCents = orderedBookings.reduce(
    (total, booking) => total + Math.round(booking.amountPayable * 100),
    0,
  );
  const amount = amountInCents / 100;
  const customer = await Customer.findById(customerId).select('email');
  if (!customer) throw new AppError(404, 'Customer not found.');

  if (batch) {
    if (
      Math.round(batch.amount * 100) !== amountInCents ||
      batch.checkoutMethod !== checkoutMethod ||
      batch.bookingIds.length !== normalizedIds.length ||
      batch.bookingIds.some(
        (bookingId, index) => String(bookingId) !== String(normalizedIds[index]),
      )
    ) {
      await releaseBookingCheckoutBatch(batch);
      throw new AppError(
        409,
        'Selected booking prices or payment details changed. Retry checkout.',
      );
    }
    const transactionCount = await PaymentTransaction.countDocuments({
      bookingCheckoutBatchId: batch._id,
    });
    if (transactionCount !== orderedBookings.length) {
      throw new AppError(
        409,
        'A range checkout is being prepared. Retry shortly.',
      );
    }
  } else {
    let newBatch: InstanceType<typeof BookingCheckoutBatch>;
    try {
      newBatch = await BookingCheckoutBatch.create({
        societyId: orderedBookings[0].societyId,
        customerId,
        bookingIds: normalizedIds,
        amount,
        currency: 'inr',
        checkoutMethod,
        status: 'Pending',
        checkoutLockKey,
      });
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw new AppError(
          409,
          'A range checkout is being prepared. Retry shortly.',
        );
      }
      throw error;
    }
    batch = newBatch;

    try {
      await PaymentTransaction.insertMany(
        orderedBookings.map(booking => ({
          bookingId: booking._id,
          bookingCheckoutBatchId: newBatch._id,
          customerId,
          societyId: booking.societyId,
          amount: booking.amountPayable,
          currency: 'inr',
          provider: 'Stripe',
          purpose: 'Booking',
          status: 'Pending',
          reference: bookingCheckoutBatchReference(newBatch._id),
          checkoutLockKey: `booking:${booking._id}`,
        })),
      );
    } catch {
      await releaseBookingCheckoutBatch(newBatch);
      throw new AppError(
        409,
        'A payment is already in progress for one or more selected bookings.',
      );
    }
  }
  const activeBatch = batch;
  if (!activeBatch) {
    throw new AppError(409, 'Range checkout could not be prepared.');
  }
  const batchReference = bookingCheckoutBatchReference(activeBatch._id);

  const session = await stripe.checkout.sessions.create(
    {
      mode: 'payment',
      customer_email: customer.email,
      client_reference_id: batchReference,
      metadata: {
        bookingCheckoutBatchId: String(activeBatch._id),
        customerId,
        checkoutMethod,
      },
      payment_method_types: [stripeCheckoutMethod(checkoutMethod)],
      line_items: orderedBookings.map(booking => ({
        quantity: 1,
        price_data: {
          currency: 'inr',
          unit_amount: Math.round(booking.amountPayable * 100),
          product_data: {
            name: booking.serviceNameSnapshot,
            description: `Car wash booking ${String(booking._id)}`,
          },
        },
      })),
      success_url: `${appUrl()}/customer/bookings?payment=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appUrl()}/customer/bookings?payment=cancelled`,
    },
    {idempotencyKey: `booking-checkout-batch-${activeBatch._id}`},
  );

  activeBatch.stripeSessionId = session.id;
  await activeBatch.save();
  await PaymentTransaction.updateMany(
    {bookingCheckoutBatchId: activeBatch._id},
    {stripeSessionId: session.id},
  );
  if (!session.url) {
    throw new Error('Stripe did not return a checkout URL');
  }
  return {url: session.url, sessionId: session.id};
};

const createMembershipCheckout = async (
  customerId: string,
  membershipId: string,
  checkoutMethod: 'Stripe' | 'UPI' = 'Stripe',
): Promise<TCheckoutResult> => {
  if (
    !Types.ObjectId.isValid(customerId) ||
    !Types.ObjectId.isValid(membershipId)
  ) {
    throw new Error('Invalid customer or membership ID');
  }

  const membership = await Membership.findOne({
    _id: membershipId,
    status: 'Pending',
    paymentStatus: { $in: ['Pending', 'Failed'] },
    isDeleted: false,
  });
  if (!membership || membership.totalAmount <= 0) {
    throw new Error('Payable pending membership not found');
  }
  if (membership.paymentMethod === 'Cash') {
    throw new AppError(
      409,
      'This membership is awaiting Admin confirmation of its offline cash payment.',
    );
  }

  const car = await Car.findOne({
    _id: membership.carId,
    createdBy: customerId,
    createdByRole: 'CUSTOMER',
    isDeleted: false,
  }).select('registrationNumber');
  if (!car) throw new Error('Membership does not belong to this customer');

  const customer = await Customer.findById(customerId).select('email');
  if (!customer) throw new Error('Customer not found');

  const stripe = stripeClient();
  const checkoutLockKey = `membership:${membership._id}`;
  const pendingTransactions = await PaymentTransaction.find({
    membershipId: membership._id,
    customerId,
    provider: 'Stripe',
    status: { $in: ['Pending', 'Failed'] },
    stripeSessionId: { $exists: true },
  }).sort({ createdAt: -1 });

  for (const transaction of pendingTransactions) {
    const checkout = await resolveExistingCheckout(
      transaction,
      stripe,
      customerId,
      checkoutMethod,
    );
    if (checkout) return checkout;
  }

  let transaction = await PaymentTransaction.findOne({
    checkoutLockKey,
    status: 'Pending',
  });
  if (!transaction) {
    transaction = await createPendingStripeTransaction({
      membershipId: membership._id,
      customerId,
      amount: membership.totalAmount,
      currency: 'inr',
      provider: 'Stripe',
      status: 'Pending',
      checkoutLockKey,
    });
  }

  const session = await stripe.checkout.sessions.create(
    {
      mode: 'payment',
      customer_email: customer.email,
      client_reference_id: String(membership._id),
      metadata: {
        paymentTransactionId: String(transaction._id),
        membershipId: String(membership._id),
        customerId,
        checkoutMethod,
      },
      payment_method_types: [stripeCheckoutMethod(checkoutMethod)],
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: 'inr',
            unit_amount: Math.round(membership.totalAmount * 100),
            product_data: {
              name: `Car wash membership - ${car.registrationNumber}`,
              description: `Membership ${String(membership._id)}`,
            },
          },
        },
      ],
      success_url: `${appUrl()}/customer/memberships?payment=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appUrl()}/customer/memberships?payment=cancelled`,
    },
    { idempotencyKey: `membership-payment-${transaction._id}` },
  );
  transaction.stripeSessionId = session.id;
  await transaction.save();
  if (!session.url) throw new Error('Stripe did not return a checkout URL');
  return { url: session.url, sessionId: session.id };
};

const createWalletRechargeCheckout = async (
  customerId: string,
  amount: number,
): Promise<TCheckoutResult> => {
  if (!Types.ObjectId.isValid(customerId)) {
    throw new AppError(400, 'Invalid customer ID');
  }
  if (!isValidRechargeAmount(amount)) {
    throw new AppError(
      400,
      'Wallet recharge must be between INR 100 and INR 50,000.',
    );
  }
  const customer = await Customer.findById(customerId).select('email');
  if (!customer) throw new AppError(404, 'Customer not found');

  const stripe = stripeClient();
  const checkoutLockKey = `wallet:${customerId}:${amount}`;
  const pendingTransactions = await PaymentTransaction.find({
    customerId,
    purpose: 'WalletRecharge',
    provider: 'Stripe',
    amount,
    status: { $in: ['Pending', 'Failed'] },
    stripeSessionId: { $exists: true },
  }).sort({ createdAt: -1 });
  for (const transaction of pendingTransactions) {
    const checkout = await resolveExistingCheckout(
      transaction,
      stripe,
      customerId,
    );
    if (checkout) return checkout;
  }

  let transaction = await PaymentTransaction.findOne({
    checkoutLockKey,
    status: 'Pending',
  });
  if (!transaction) {
    transaction = await createPendingStripeTransaction({
      customerId,
      purpose: 'WalletRecharge',
      amount,
      currency: 'inr',
      provider: 'Stripe',
      status: 'Pending',
      checkoutLockKey,
    });
  }
  const session = await stripe.checkout.sessions.create(
    {
      mode: 'payment',
      customer_email: customer.email,
      client_reference_id: customerId,
      metadata: {
        paymentTransactionId: String(transaction._id),
        purpose: 'WalletRecharge',
        customerId,
      },
      line_items: [
        {
          quantity: 1,
          price_data: {
            currency: 'inr',
            unit_amount: Math.round(amount * 100),
            product_data: {
              name: 'Car wash wallet recharge',
              description: `Wallet recharge of INR ${amount}`,
            },
          },
        },
      ],
      success_url: `${appUrl()}/customer/wallet?payment=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appUrl()}/customer/wallet?payment=cancelled`,
    },
    { idempotencyKey: `wallet-recharge-${transaction._id}` },
  );
  transaction.stripeSessionId = session.id;
  await transaction.save();
  if (!session.url) throw new Error('Stripe did not return a checkout URL');
  return { url: session.url, sessionId: session.id };
};

const refundBookingCheckoutBatch = async (
  batch: InstanceType<typeof BookingCheckoutBatch>,
  session: Stripe.Checkout.Session,
  reason: string,
) => {
  const paymentIntentId =
    typeof session.payment_intent === 'string'
      ? session.payment_intent
      : session.payment_intent?.id;
  if (!paymentIntentId) {
    throw new Error('Stripe payment intent is unavailable for range refund');
  }
  const refund = await stripeClient().refunds.create(
    {
      payment_intent: paymentIntentId,
      reason: 'duplicate',
      metadata: {
        bookingCheckoutBatchId: String(batch._id),
        reason,
      },
    },
    {idempotencyKey: `booking-batch-refund-${batch._id}`},
  );
  await Booking.updateMany(
    {paymentReference: session.id, customerId: batch.customerId},
    {
      $set: {paymentStatus: 'Pending'},
      $unset: {paymentReference: 1},
    },
  );
  await PaymentTransaction.updateMany(
    {
      bookingCheckoutBatchId: batch._id,
      status: {$in: ['Pending', 'Paid']},
    },
    {
      $set: {
        status: 'Refunded',
        stripePaymentIntentId: paymentIntentId,
        verifiedAt: new Date(),
        refundedAt: new Date(),
        refundReference: refund.id,
        refundReason: reason,
      },
      $unset: {checkoutLockKey: 1},
    },
  );
  batch.status = 'Refunded';
  batch.stripePaymentIntentId = paymentIntentId;
  batch.checkoutLockKey = undefined;
  await batch.save();
  await NotificationService.sendCustomerPaymentEmail(
    batch.customerId,
    'Range payment refunded',
    `Your range payment was refunded. Reference: ${refund.id}.`,
  );
};

const applyPaidBookingCheckoutBatch = async (
  session: Stripe.Checkout.Session,
  batchId: string,
  expectedCustomerId?: string,
) => {
  const batch = await BookingCheckoutBatch.findOne({
    _id: batchId,
    stripeSessionId: session.id,
    ...(expectedCustomerId
      ? {customerId: new Types.ObjectId(expectedCustomerId)}
      : {}),
  });
  if (!batch) throw new Error('Range payment transaction not found');
  if (batch.status === 'Refunded') return batch;

  const transactions = await PaymentTransaction.find({
    bookingCheckoutBatchId: batch._id,
    provider: 'Stripe',
  }).select('+bookingCheckoutBatchId');
  const sessionTotal = Math.round(batch.amount * 100);
  if (
    session.payment_status !== 'paid' ||
    session.currency !== batch.currency ||
    session.amount_total !== sessionTotal ||
    session.metadata?.bookingCheckoutBatchId !== String(batch._id) ||
    session.metadata?.customerId !== String(batch.customerId) ||
    transactions.length !== batch.bookingIds.length ||
    transactions.reduce(
      (total, transaction) => total + Math.round(transaction.amount * 100),
      0,
    ) !== sessionTotal
  ) {
    await refundBookingCheckoutBatch(
      batch,
      session,
      'The range payment did not match its stored bookings.',
    );
    return batch;
  }
  if (
    batch.status === 'Paid' &&
    transactions.every(transaction => transaction.status === 'Paid')
  ) {
    return batch;
  }

  const bookings = await Booking.find({
    _id: {$in: batch.bookingIds},
    customerId: batch.customerId,
    paymentType: 'Individual',
    isDeleted: false,
  });
  const bookingMap = new Map(
    bookings.map(booking => [String(booking._id), booking]),
  );
  const batchTransactions = new Map(
    transactions.map(transaction => [String(transaction.bookingId), transaction]),
  );
  const hasConflict = batch.bookingIds.some(bookingId => {
    const key = String(bookingId);
    const booking = bookingMap.get(key);
    const transaction = batchTransactions.get(key);
    return (
      !booking ||
      !transaction ||
      booking.amountPayable !== transaction.amount ||
      booking.status === 'Cancelled' ||
      transaction.status === 'Refunded' ||
      (booking.paymentStatus === 'Paid' &&
        booking.paymentReference !== session.id)
    );
  });
  if (hasConflict) {
    await refundBookingCheckoutBatch(
      batch,
      session,
      'A booking in the selected range is no longer payable.',
    );
    return batch;
  }

  for (const bookingId of batch.bookingIds) {
    const booking = bookingMap.get(String(bookingId))!;
    if (
      booking.paymentStatus !== 'Paid' ||
      booking.paymentReference !== session.id
    ) {
      const updatedBooking = await Booking.findOneAndUpdate(
        {
          _id: booking._id,
          customerId: batch.customerId,
          paymentStatus: {$ne: 'Paid'},
          isDeleted: false,
        },
        {
          $set: {
            paymentStatus: 'Paid',
            paymentMethod: batch.checkoutMethod,
            paymentReference: session.id,
          },
        },
        {new: true, runValidators: true},
      );
      if (!updatedBooking) {
        const currentBooking = await Booking.findById(booking._id);
        if (
          currentBooking?.paymentStatus === 'Paid' &&
          currentBooking.paymentReference !== session.id
        ) {
          await refundBookingCheckoutBatch(
            batch,
            session,
            'A booking was paid by another method.',
          );
          return batch;
        }
        if (currentBooking?.paymentReference !== session.id) {
          throw new Error('Range booking payment could not be updated');
        }
      }
    }
  }

  const paymentIntentId =
    typeof session.payment_intent === 'string'
      ? session.payment_intent
      : session.payment_intent?.id;
  for (const transaction of transactions) {
    const wasPaid = transaction.status === 'Paid';
    transaction.status = 'Paid';
    transaction.stripePaymentIntentId = paymentIntentId;
    transaction.verifiedAt = transaction.verifiedAt ?? new Date();
    transaction.checkoutLockKey = undefined;
    await transaction.save();
    if (!wasPaid) {
      await WalletService.applyPaymentRewards(transaction._id);
      await NotificationService.sendCustomerPaymentEmail(
        transaction.customerId,
        'CarWash payment confirmed',
        `INR ${transaction.amount} payment for your booking has been confirmed.`,
      );
      await NotificationService.notifyBookingEvent(
        String(transaction.bookingId),
        'payment.succeeded',
        {role: 'SYSTEM'},
        String(transaction._id),
      );
    }
  }

  batch.status = 'Paid';
  batch.stripePaymentIntentId = paymentIntentId;
  batch.checkoutLockKey = undefined;
  await batch.save();
  return batch;
};

const applyPaidCheckoutSession = async (
  session: Stripe.Checkout.Session,
  expectedCustomerId?: string,
) => {
  const batchId = session.metadata?.bookingCheckoutBatchId;
  if (batchId) {
    if (!Types.ObjectId.isValid(batchId)) {
      throw new Error('Stripe session has an invalid range payment reference');
    }
    return applyPaidBookingCheckoutBatch(session, batchId, expectedCustomerId);
  }

  const transactionId = session.metadata?.paymentTransactionId;
  if (!transactionId || !Types.ObjectId.isValid(transactionId)) {
    throw new Error('Stripe session is missing its payment reference');
  }

  const transaction = await PaymentTransaction.findOne({
    _id: transactionId,
    provider: 'Stripe',
    stripeSessionId: session.id,
    ...(expectedCustomerId
      ? { customerId: new Types.ObjectId(expectedCustomerId) }
      : {}),
  });
  if (!transaction) throw new Error('Payment transaction not found');
  if (!transaction.customerId) {
    throw new Error('Payment transaction has no customer owner');
  }

  const purpose =
    transaction.purpose ??
    (transaction.bookingId
      ? 'Booking'
      : transaction.membershipId
        ? 'Membership'
        : 'WalletRecharge');
  if (purpose === 'WalletRecharge') {
    if (
      session.payment_status !== 'paid' ||
      session.currency !== transaction.currency ||
      session.amount_total !== Math.round(transaction.amount * 100) ||
      session.metadata?.purpose !== 'WalletRecharge' ||
      session.metadata?.customerId !== String(transaction.customerId)
    ) {
      throw new Error('Stripe payment does not match the wallet recharge amount or owner');
    }
    if (transaction.status === 'Refunded') {
      return WalletService.getWallet(String(transaction.customerId));
    }
    await WalletService.applyWalletRechargePayment(
      transaction.customerId,
      transaction._id,
      transaction.amount,
      typeof session.payment_intent === 'string'
        ? session.payment_intent
        : session.payment_intent?.id,
    );
    if (transaction.status !== 'Paid') {
      await NotificationService.sendCustomerPaymentEmail(
        transaction.customerId,
        'CarWash wallet recharged',
        `INR ${transaction.amount} has been added to your wallet.`,
      );
    }
    return WalletService.getWallet(String(transaction.customerId));
  }

  const targetId = transaction.membershipId ?? transaction.bookingId;
  const targetMetadata = transaction.membershipId
    ? session.metadata?.membershipId
    : session.metadata?.bookingId;
  if (
    !targetId ||
    session.payment_status !== 'paid' ||
    session.currency !== transaction.currency ||
    session.amount_total !== Math.round(transaction.amount * 100) ||
    targetMetadata !== String(targetId) ||
    session.metadata?.customerId !== String(transaction.customerId)
  ) {
    throw new Error('Stripe payment does not match the booking amount or owner');
  }

  if (transaction.status === 'Paid') {
    await WalletService.applyPaymentRewards(transaction._id);
    if (transaction.membershipId) {
      await BookingService.ensureMonthlyMembershipSchedule(
        String(transaction.membershipId),
      );
    }
    return transaction.membershipId
      ? Membership.findById(transaction.membershipId)
      : Booking.findById(transaction.bookingId);
  }
  if (transaction.status === 'Refunded') {
    return transaction.membershipId
      ? Membership.findById(transaction.membershipId)
      : Booking.findById(transaction.bookingId);
  }

  let booking;
  if (transaction.membershipId) {
    const membership = await Membership.findOne({
      _id: transaction.membershipId,
      isDeleted: false,
    });
    const car = membership
      ? await Car.findOne({
          _id: membership.carId,
          createdBy: transaction.customerId,
          createdByRole: 'CUSTOMER',
          isDeleted: false,
        }).select('_id')
      : null;
    if (!membership) {
      throw new Error('Pending membership for this payment was not found');
    }
    if (!car) {
      await refundDuplicateCheckout(
        transaction,
        session,
        'The membership is no longer available.',
      );
      return membership;
    }
    if (Math.round(membership.totalAmount * 100) !== Math.round(transaction.amount * 100)) {
      await refundDuplicateCheckout(
        transaction,
        session,
        'The membership amount changed after checkout was created.',
      );
      return membership;
    }
    const otherPaidTransaction = await PaymentTransaction.exists({
      membershipId: membership._id,
      status: 'Paid',
      _id: { $ne: transaction._id },
    });
    if (
      membership.paymentStatus === 'Refunded' ||
      otherPaidTransaction ||
      (membership.paymentStatus === 'Paid' &&
        membership.paymentReference &&
        membership.paymentReference !== session.id) ||
      (membership.status !== 'Pending' &&
        !(
          membership.status === 'Active' &&
          membership.paymentStatus === 'Paid'
        ))
    ) {
      await refundDuplicateCheckout(
        transaction,
        session,
        'The membership already has a successful payment.',
      );
      return membership;
    }
    const updatedMembership = await Membership.updateOne(
      {
        _id: membership._id,
        status: 'Pending',
        paymentStatus: { $in: ['Pending', 'Failed'] },
        isDeleted: false,
      },
      {
        $set: {
          status: 'Active',
          paymentStatus: 'Paid',
          paymentMethod:
            session.metadata?.checkoutMethod === 'UPI' ? 'UPI' : 'Stripe',
          paymentReference: session.id,
        },
      },
    );
    if (!updatedMembership.modifiedCount) {
      const currentMembership = await Membership.findById(membership._id);
      if (currentMembership?.paymentStatus !== 'Paid') {
        throw new Error('Membership payment could not be activated');
      }
      const currentPaidTransaction = await PaymentTransaction.exists({
        membershipId: membership._id,
        status: 'Paid',
        _id: { $ne: transaction._id },
      });
      if (
        (currentMembership.paymentReference &&
          currentMembership.paymentReference !== session.id) ||
        currentPaidTransaction
      ) {
        await refundDuplicateCheckout(
          transaction,
          session,
          'The membership was paid by another transaction.',
        );
        return currentMembership;
      }
    }
    await OfferServices.consumeCouponRedemption(String(membership._id));
  } else {
    booking = await Booking.findOne({
      _id: transaction.bookingId,
      customerId: transaction.customerId,
      paymentType: 'Individual',
      isDeleted: false,
    });
    if (!booking) throw new Error('Booking for this payment was not found');
    if (Math.round(booking.amountPayable * 100) !== Math.round(transaction.amount * 100)) {
      await refundDuplicateCheckout(
        transaction,
        session,
        'The booking amount changed after checkout was created.',
      );
      return booking;
    }
    if (
      booking.status === 'Cancelled' ||
      (booking.paymentStatus === 'Paid' &&
        booking.paymentReference !== session.id)
    ) {
      await refundDuplicateCheckout(
        transaction,
        session,
        'The booking was cancelled or already paid by another method.',
      );
      return booking;
    }

    if (booking.paymentStatus !== 'Paid') {
      const updated = await Booking.findOneAndUpdate(
        {
          _id: booking._id,
          customerId: transaction.customerId,
          paymentStatus: { $ne: 'Paid' },
          isDeleted: false,
        },
        {
          $set: {
            paymentStatus: 'Paid',
            paymentMethod:
              session.metadata?.checkoutMethod === 'UPI' ? 'UPI' : 'Stripe',
            paymentReference: session.id,
          },
        },
        { new: true, runValidators: true },
      );
      if (!updated) {
        const currentBooking = await Booking.findById(booking._id);
        if (
          currentBooking?.paymentStatus === 'Paid' &&
          currentBooking.paymentReference !== session.id
        ) {
          await refundDuplicateCheckout(
            transaction,
            session,
            'The booking was paid by another transaction.',
          );
          return currentBooking;
        }
        if (currentBooking?.paymentStatus !== 'Paid') {
          throw new Error('Booking payment could not be updated');
        }
      }
    }
  }

  transaction.status = 'Paid';
  transaction.stripePaymentIntentId =
    typeof session.payment_intent === 'string'
      ? session.payment_intent
      : session.payment_intent?.id;
  transaction.verifiedAt = new Date();
  transaction.checkoutLockKey = undefined;
  await transaction.save();
  await WalletService.applyPaymentRewards(transaction._id);
  if (transaction.membershipId) {
    await BookingService.ensureMonthlyMembershipSchedule(
      String(transaction.membershipId),
    );
  }

  const paymentTargetLabel = transaction.membershipId
    ? 'membership'
    : 'booking';
  await NotificationService.sendCustomerPaymentEmail(
    transaction.customerId,
    'CarWash payment confirmed',
    `Your INR ${transaction.amount} payment for your ${paymentTargetLabel} has been confirmed.`,
  );
  if (booking) {
    await NotificationService.notifyBookingEvent(
      String(booking._id),
      'payment.succeeded',
      { role: 'SYSTEM' },
      String(transaction._id),
    );
  }

  return booking ?? Membership.findById(transaction.membershipId);
};

const confirmBookingCheckout = async (customerId: string, sessionId: string) => {
  const session = await stripeClient().checkout.sessions.retrieve(sessionId);
  return applyPaidCheckoutSession(session, customerId);
};

const recordOfflineBookingPayment = async (
  adminId: string,
  bookingId: string,
  method: 'Cash' | 'UPI',
  reference?: string,
) => {
  if (!Types.ObjectId.isValid(bookingId)) throw new Error('Invalid booking ID');

  const unpaidStatuses = { $in: ['Pending', 'Failed'] };
  const eligibleStatuses: Record<string, unknown>[] = [
    {
      paymentStatus: unpaidStatuses,
      status: { $nin: ['Cancelled', 'Completed'] },
    },
  ];
  if (method === 'Cash') {
    eligibleStatuses.push({
      paymentStatus: unpaidStatuses,
      status: 'Completed',
      paymentMethod: 'Cash',
      cashCollectionStatus: 'NotReceived',
    });
  }
  const booking = await Booking.findOne({
    _id: bookingId,
    paymentType: 'Individual',
    $or: eligibleStatuses,
    isDeleted: false,
  });

  if (!booking || booking.amountPayable <= 0) {
    throw new Error('Unpaid individual booking not found');
  }

  const transaction = await PaymentTransaction.create({
    bookingId: booking._id,
    customerId: booking.customerId,
    amount: booking.amountPayable,
    currency: 'inr',
    provider: method,
    status: 'Pending',
    reference: reference?.trim(),
    recordedBy: new Types.ObjectId(adminId),
  });

  let updatedBooking;
  try {
    updatedBooking = await Booking.findOneAndUpdate(
      {
        _id: booking._id,
        $or: eligibleStatuses,
        isDeleted: false,
      },
      {
        $set: {
          paymentStatus: 'Paid',
          paymentMethod: method,
          paymentReference: reference?.trim(),
          ...(method === 'Cash'
            ? {
                cashCollectionStatus: 'Received',
                cashCollectionUpdatedAt: new Date(),
                cashCollectionUpdatedByAdmin: new Types.ObjectId(adminId),
              }
            : {}),
        },
      },
      { new: true, runValidators: true },
    );
    if (!updatedBooking) {
      transaction.status = 'Failed';
      await transaction.save();
      throw new Error('Booking payment was already recorded by another request');
    }

    transaction.status = 'Paid';
    transaction.verifiedAt = new Date();
    await transaction.save();
    await WalletService.applyPaymentRewards(transaction._id);
    await NotificationService.sendCustomerPaymentEmail(
      booking.customerId,
      'CarWash payment confirmed',
      `Your INR ${transaction.amount} payment for your booking has been recorded.`,
    );
    await NotificationService.notifyBookingEvent(
      String(booking._id),
      'payment.succeeded',
      { id: adminId, role: 'ADMIN' },
      String(transaction._id),
    );
  } catch (error) {
    if (transaction.status === 'Pending') {
      transaction.status = 'Failed';
      await transaction.save();
    }
    throw error;
  }

  return updatedBooking;
};

const recordOfflineMembershipPayment = async (
  adminId: string,
  membershipId: string,
  method: 'Cash' | 'UPI',
  reference?: string,
) => {
  if (!Types.ObjectId.isValid(membershipId)) {
    throw new Error('Invalid membership ID');
  }
  const membership = await Membership.findOne({
    _id: membershipId,
    status: 'Pending',
    paymentStatus: { $in: ['Pending', 'Failed'] },
    isDeleted: false,
  });
  if (!membership || membership.totalAmount <= 0) {
    throw new Error('Unpaid pending membership not found');
  }
  const car = await Car.findById(membership.carId).select('createdBy');
  if (!car) throw new Error('Membership car not found');

  const transaction = await PaymentTransaction.create({
    membershipId: membership._id,
    customerId: car.createdBy,
    amount: membership.totalAmount,
    currency: 'inr',
    provider: method,
    status: 'Pending',
    reference: reference?.trim(),
    recordedBy: new Types.ObjectId(adminId),
  });
  try {
    const updated = await Membership.findOneAndUpdate(
      {
        _id: membership._id,
        status: 'Pending',
        paymentStatus: { $in: ['Pending', 'Failed'] },
        isDeleted: false,
      },
      {
        $set: {
          status: 'Active',
          paymentStatus: 'Paid',
          paymentMethod: method,
          paymentReference: String(transaction._id),
        },
      },
      { new: true, runValidators: true },
    );
    if (!updated) {
      throw new Error('Membership payment was already recorded by another request');
    }
    transaction.status = 'Paid';
    transaction.verifiedAt = new Date();
    await transaction.save();
    await WalletService.applyPaymentRewards(transaction._id);
    await OfferServices.consumeCouponRedemption(String(membership._id));
    await NotificationService.sendCustomerPaymentEmail(
      car.createdBy,
      'CarWash membership payment confirmed',
      `Your INR ${transaction.amount} membership payment has been recorded. Your membership is active.`,
    );
  } catch (error) {
    transaction.status = 'Failed';
    await transaction.save();
    throw error;
  }
  await BookingService.ensureMonthlyMembershipSchedule(
    String(membership._id),
  );
  return Membership.findById(membership._id);
};

const listPaymentTransactions = async (filters: {
  page?: number;
  limit?: number;
  status?: string;
  provider?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}) => {
  const page = Math.max(1, Math.floor(Number(filters.page) || 1));
  const limit = Math.min(
    100,
    Math.max(1, Math.floor(Number(filters.limit) || 20)),
  );
  const query: Record<string, unknown> = {};
  if (filters.status) query.status = filters.status;
  if (filters.provider) query.provider = filters.provider;
  const societyFilter = await getSocietyPaymentFilter();
  if (societyFilter) query.$and = [societyFilter];
  const sortFields: Record<string, string> = {
    createdAt: 'createdAt',
    purpose: 'purpose',
    amount: 'amount',
    refundedAmount: 'refundedAmount',
    provider: 'provider',
    status: 'status',
    refundRequestStatus: 'refundRequestStatus',
    reference: 'reference',
    refundReference: 'refundReference',
  };
  const sortBy = filters.sortBy === 'customer' || filters.sortBy === 'serviceName'
    ? filters.sortBy
    : sortFields[filters.sortBy ?? 'createdAt']
      ? filters.sortBy ?? 'createdAt'
      : 'createdAt';
  const sortOrder = filters.sortOrder === 'asc' ? 1 : -1;
  let data;
  if (sortBy === 'customer' || sortBy === 'serviceName') {
    const orderedIds = await PaymentTransaction.aggregate([
      { $match: query },
      {
        $lookup: {
          from: Customer.collection.name,
          localField: 'customerId',
          foreignField: '_id',
          as: '_sortCustomer',
        },
      },
      {
        $lookup: {
          from: Booking.collection.name,
          localField: 'bookingId',
          foreignField: '_id',
          as: '_sortBooking',
        },
      },
      {
        $addFields: {
          _sortServiceName: {
            $ifNull: [
              { $arrayElemAt: ['$_sortBooking.serviceNameSnapshot', 0] },
              '$purpose',
            ],
          },
        },
      },
      { $unwind: { path: '$_sortCustomer', preserveNullAndEmptyArrays: true } },
      {
        $sort: {
          [sortBy === 'customer' ? '_sortCustomer.name' : '_sortServiceName']:
            sortOrder,
          _id: sortOrder,
        },
      },
      { $skip: (page - 1) * limit },
      { $limit: limit },
      { $project: { _id: 1 } },
    ]).exec();
    const transactions = await PaymentTransaction.find({
      ...query,
      _id: { $in: orderedIds.map(({ _id }) => _id) },
    })
      .populate('bookingId')
      .populate('membershipId')
      .populate('customerId', 'name email phone')
      .populate('recordedBy', 'name email')
      .populate('recordedByWorker', 'name email')
      .populate('refundedBy', 'name email');
    const byId = new Map(transactions.map((transaction) => [String(transaction._id), transaction]));
    data = orderedIds
      .map(({ _id }) => byId.get(String(_id)))
      .filter((transaction) => transaction !== undefined);
  } else {
    data = await PaymentTransaction.find(query)
      .populate('bookingId')
      .populate('membershipId')
      .populate('customerId', 'name email phone')
      .populate('recordedBy', 'name email')
      .populate('recordedByWorker', 'name email')
      .populate('refundedBy', 'name email')
      .sort({ [sortFields[sortBy]]: sortOrder, _id: sortOrder })
      .skip((page - 1) * limit)
      .limit(limit);
  }
  const total = await PaymentTransaction.countDocuments(query);
  return {
    data,
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};

const listCustomerPaymentTransactions = async (
  customerId: string,
  filters: {
    page?: number;
    limit?: number;
    status?: string;
    provider?: string;
    from?: string;
    to?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  },
) => {
  if (!Types.ObjectId.isValid(customerId)) {
    throw new AppError(400, 'Invalid customer ID');
  }
  const page = Math.max(1, Math.floor(Number(filters.page) || 1));
  const limit = Math.min(100, Math.max(1, Math.floor(Number(filters.limit) || 20)));
  const query: Record<string, unknown> = {
    customerId: new Types.ObjectId(customerId),
  };
  if (filters.status) query.status = filters.status;
  if (filters.provider) query.provider = filters.provider;
  const createdAt: Record<string, Date> = {};
  if (filters.from) {
    createdAt.$gte = new Date(`${filters.from}T00:00:00.000Z`);
  }
  if (filters.to) {
    const endDate = new Date(`${filters.to}T00:00:00.000Z`);
    endDate.setUTCDate(endDate.getUTCDate() + 1);
    createdAt.$lt = endDate;
  }
  if (Object.keys(createdAt).length) query.createdAt = createdAt;

  const sortFields: Record<string, string> = {
    createdAt: 'createdAt',
    purpose: 'purpose',
    provider: 'provider',
    amount: 'amount',
    refundedAmount: 'refundedAmount',
    status: 'status',
    refundRequestStatus: 'refundRequestStatus',
    refundRequestDecisionReason: 'refundRequestDecisionReason',
    reference: 'reference',
  };
  const relatedSortFields: Record<string, string> = {
    serviceName: '_sortServiceName',
    scheduleDate: '_sortScheduleDate',
    scheduleEndDate: '_sortScheduleEndDate',
    scheduleTime: '_sortScheduleTime',
    collector: '_sortCollector',
  };
  const sortBy = filters.sortBy &&
    (sortFields[filters.sortBy] || relatedSortFields[filters.sortBy])
    ? filters.sortBy
    : 'createdAt';
  const sortOrder = filters.sortOrder === 'asc' ? 1 : -1;
  let data;
  if (relatedSortFields[sortBy]) {
    const orderedIds = await PaymentTransaction.aggregate([
      { $match: query },
      {
        $lookup: {
          from: Booking.collection.name,
          localField: 'bookingId',
          foreignField: '_id',
          as: '_sortBooking',
        },
      },
      {
        $lookup: {
          from: Membership.collection.name,
          localField: 'membershipId',
          foreignField: '_id',
          as: '_sortMembership',
        },
      },
      {
        $lookup: {
          from: Worker.collection.name,
          localField: 'recordedByWorker',
          foreignField: '_id',
          as: '_sortWorker',
        },
      },
      {
        $addFields: {
          _sortServiceName: {
            $arrayElemAt: ['$_sortBooking.serviceNameSnapshot', 0],
          },
          _sortScheduleDate: {
            $ifNull: [
              { $arrayElemAt: ['$_sortBooking.bookingDate', 0] },
              { $arrayElemAt: ['$_sortMembership.startDate', 0] },
            ],
          },
          _sortScheduleEndDate: {
            $arrayElemAt: ['$_sortMembership.endDate', 0],
          },
          _sortScheduleTime: {
            $arrayElemAt: ['$_sortBooking.bookingTime', 0],
          },
          _sortCollector: { $arrayElemAt: ['$_sortWorker.name', 0] },
        },
      },
      { $sort: { [relatedSortFields[sortBy]]: sortOrder, _id: sortOrder } },
      { $skip: (page - 1) * limit },
      { $limit: limit },
      { $project: { _id: 1 } },
    ]).exec();
    const transactions = await PaymentTransaction.find({
      ...query,
      _id: { $in: orderedIds.map(({ _id }) => _id) },
    })
      .populate({
        path: 'bookingId',
        select: 'bookingDate bookingTime serviceNameSnapshot status paymentType paymentMethod',
      })
      .populate({
        path: 'membershipId',
        select: 'startDate endDate status paymentStatus totalAmount',
      })
      .populate('recordedByWorker', 'name')
      ;
    const byId = new Map(transactions.map((transaction) => [String(transaction._id), transaction]));
    data = orderedIds
      .map(({ _id }) => byId.get(String(_id)))
      .filter((transaction) => transaction !== undefined);
  } else {
    data = await PaymentTransaction.find(query)
      .populate({
        path: 'bookingId',
        select: 'bookingDate bookingTime serviceNameSnapshot status paymentType paymentMethod',
      })
      .populate({
        path: 'membershipId',
        select: 'startDate endDate status paymentStatus totalAmount',
      })
      .populate('recordedByWorker', 'name')
      .sort({ [sortFields[sortBy]]: sortOrder, _id: sortOrder })
      .skip((page - 1) * limit)
      .limit(limit);
  }
  const [total, totals] = await Promise.all([
    PaymentTransaction.countDocuments(query),
    PaymentTransaction.aggregate([
      { $match: query },
      {
        $group: {
          _id: null,
          paidAmount: {
            $sum: {
              $cond: [
                { $eq: ['$status', 'Paid'] },
                {
                  $subtract: [
                    '$amount',
                    { $ifNull: ['$refundedAmount', 0] },
                  ],
                },
                0,
              ],
            },
          },
          refundedAmount: {
            $sum: {
              $cond: [
                { $eq: ['$status', 'Refunded'] },
                '$amount',
                { $ifNull: ['$refundedAmount', 0] },
              ],
            },
          },
          pendingAmount: {
            $sum: {
              $cond: [{ $eq: ['$status', 'Pending'] }, '$amount', 0],
            },
          },
          cashPaidAmount: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $eq: ['$provider', 'Cash'] },
                    { $eq: ['$status', 'Paid'] },
                  ],
                },
                {
                  $subtract: [
                    '$amount',
                    { $ifNull: ['$refundedAmount', 0] },
                  ],
                },
                0,
              ],
            },
          },
          onlinePaidAmount: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $in: ['$provider', ['Stripe', 'UPI']] },
                    { $eq: ['$status', 'Paid'] },
                  ],
                },
                {
                  $subtract: [
                    '$amount',
                    { $ifNull: ['$refundedAmount', 0] },
                  ],
                },
                0,
              ],
            },
          },
        },
      },
    ]),
  ]);
  return {
    data,
    summary: totals[0] ?? {
      paidAmount: 0,
      refundedAmount: 0,
      pendingAmount: 0,
      cashPaidAmount: 0,
      onlinePaidAmount: 0,
    },
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};

const listCashCollections = async (filters: {
  page?: number;
  limit?: number;
  status?: 'NotRecorded' | 'Received' | 'NotReceived';
  from?: string;
  to?: string;
  sortBy?: string;
  sortOrder?: 'asc' | 'desc';
}) => {
  const page = Math.max(1, Math.floor(Number(filters.page) || 1));
  const limit = Math.min(100, Math.max(1, Math.floor(Number(filters.limit) || 20)));
  const query: Record<string, unknown> = {
    paymentType: 'Individual',
    paymentMethod: 'Cash',
    isDeleted: false,
    status: { $ne: 'Cancelled' },
  };
  if (filters.status === 'NotRecorded') {
    query.$or = [
      { cashCollectionStatus: 'NotRecorded' },
      {
        cashCollectionStatus: { $exists: false },
        paymentStatus: { $ne: 'Paid' },
      },
    ];
  } else if (filters.status) {
    query.$or =
      filters.status === 'Received'
        ? [
            { cashCollectionStatus: 'Received' },
            {
              cashCollectionStatus: { $exists: false },
              paymentStatus: 'Paid',
            },
          ]
        : [{ cashCollectionStatus: filters.status }];
  }
  const bookingDate: Record<string, Date> = {};
  if (filters.from) bookingDate.$gte = new Date(`${filters.from}T00:00:00.000Z`);
  if (filters.to) {
    const endDate = new Date(`${filters.to}T00:00:00.000Z`);
    endDate.setUTCDate(endDate.getUTCDate() + 1);
    bookingDate.$lt = endDate;
  }
  if (Object.keys(bookingDate).length) query.bookingDate = bookingDate;

  const sortFields: Record<string, string> = {
    bookingDate: 'bookingDate',
    bookingTime: 'bookingTime',
    serviceNameSnapshot: 'serviceNameSnapshot',
    cashCollectionReportedStatus: 'cashCollectionReportedStatus',
    cashCollectionReportedAt: 'cashCollectionReportedAt',
    cashCollectionUpdatedAt: 'cashCollectionUpdatedAt',
    amountPayable: 'amountPayable',
    cashCollectionStatus: 'cashCollectionStatus',
    paymentStatus: 'paymentStatus',
    cashSettlementStatus: 'cashSettlementStatus',
    cashSettlementNote: 'cashSettlementNote',
    cashSettlementReference: 'cashSettlementReference',
    cashSettlementUpdatedAt: 'cashSettlementUpdatedAt',
  };
  const sortBy = filters.sortBy && (sortFields[filters.sortBy] ||
    ['customer', 'customerPhone', 'car', 'worker', 'collector', 'settlementReviewer'].includes(filters.sortBy))
    ? filters.sortBy
    : 'bookingDate';
  const sortOrder = filters.sortOrder === 'asc' ? 1 : -1;
  const relatedSortFields: Record<string, string> = {
    customer: '_sortCustomer.name',
    customerPhone: '_sortCustomerContact',
    car: '_sortCarValue',
    worker: '_sortWorker.name',
    collector: '_sortCollector',
    settlementReviewer: '_sortSettlementReviewer',
    cashCollectionStatus: '_sortCollectionStatus',
    cashSettlementStatus: '_sortSettlementStatus',
  };
  let data;
  if (relatedSortFields[sortBy]) {
    const orderedIds = await Booking.aggregate([
      { $match: query },
      {
        $lookup: {
          from: Customer.collection.name,
          localField: 'customerId',
          foreignField: '_id',
          as: '_sortCustomer',
        },
      },
      {
        $lookup: {
          from: Car.collection.name,
          localField: 'carId',
          foreignField: '_id',
          as: '_sortCar',
        },
      },
      {
        $lookup: {
          from: Worker.collection.name,
          localField: 'workerId',
          foreignField: '_id',
          as: '_sortWorker',
        },
      },
      {
        $lookup: {
          from: Worker.collection.name,
          localField: 'cashCollectionUpdatedByWorker',
          foreignField: '_id',
          as: '_sortCollectorWorker',
        },
      },
      {
        $lookup: {
          from: User.collection.name,
          localField: 'cashCollectionUpdatedByAdmin',
          foreignField: '_id',
          as: '_sortCollectorAdmin',
        },
      },
      {
        $lookup: {
          from: User.collection.name,
          localField: 'cashSettlementUpdatedBy',
          foreignField: '_id',
          as: '_sortReviewer',
        },
      },
      {
        $addFields: {
          _sortCarValue: {
            $ifNull: [
              { $arrayElemAt: ['$_sortCar.registrationNumber', 0] },
              {
                $ifNull: [
                  { $arrayElemAt: ['$_sortCar.carNumber', 0] },
                  { $arrayElemAt: ['$_sortCar.plateNumber', 0] },
                ],
              },
            ],
          },
          _sortCollector: {
            $ifNull: [
              { $arrayElemAt: ['$_sortCollectorWorker.name', 0] },
              { $arrayElemAt: ['$_sortCollectorAdmin.name', 0] },
            ],
          },
          _sortSettlementReviewer: {
            $arrayElemAt: ['$_sortReviewer.name', 0],
          },
          _sortCustomerContact: {
            $ifNull: [
              { $arrayElemAt: ['$_sortCustomer.phone', 0] },
              { $arrayElemAt: ['$_sortCustomer.email', 0] },
            ],
          },
          _sortCollectionStatus: {
            $ifNull: [
              '$cashCollectionStatus',
              {
                $cond: [
                  { $eq: ['$paymentStatus', 'Paid'] },
                  'Received',
                  'NotRecorded',
                ],
              },
            ],
          },
          _sortSettlementStatus: {
            $ifNull: ['$cashSettlementStatus', 'Pending review'],
          },
        },
      },
      { $sort: { [relatedSortFields[sortBy]]: sortOrder, _id: sortOrder } },
      { $skip: (page - 1) * limit },
      { $limit: limit },
      { $project: { _id: 1 } },
    ]).exec();
    const bookings = await Booking.find({
      ...query,
      _id: { $in: orderedIds.map(({ _id }) => _id) },
    })
      .populate('customerId', 'name email phone')
      .populate('workerId', 'name email')
      .populate('cashCollectionUpdatedByWorker', 'name email')
      .populate('cashCollectionUpdatedByAdmin', 'name email')
      .populate('cashCollectionReportedByWorker', 'name email')
      .populate('cashSettlementUpdatedBy', 'name email')
      .populate('carId', 'registrationNumber carNumber plateNumber');
    const byId = new Map(bookings.map((booking) => [String(booking._id), booking]));
    data = orderedIds
      .map(({ _id }) => byId.get(String(_id)))
      .filter((booking) => booking !== undefined);
  } else {
    data = await Booking.find(query)
      .populate('customerId', 'name email phone')
      .populate('workerId', 'name email')
      .populate('cashCollectionUpdatedByWorker', 'name email')
      .populate('cashCollectionUpdatedByAdmin', 'name email')
      .populate('cashCollectionReportedByWorker', 'name email')
      .populate('cashSettlementUpdatedBy', 'name email')
      .populate('carId', 'registrationNumber carNumber plateNumber')
      .sort({ [sortFields[sortBy]]: sortOrder, _id: sortOrder })
      .skip((page - 1) * limit)
      .limit(limit);
  }
  const [total, totals] = await Promise.all([
    Booking.countDocuments(query),
    Booking.aggregate([
      { $match: query },
      {
        $group: {
          _id: null,
          collectedAmount: {
            $sum: {
              $cond: [{ $eq: ['$paymentStatus', 'Paid'] }, '$amountPayable', 0],
            },
          },
          outstandingAmount: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $ne: ['$paymentStatus', 'Paid'] },
                    { $ne: ['$paymentStatus', 'Refunded'] },
                  ],
                },
                '$amountPayable',
                0,
              ],
            },
          },
          receivedCount: {
            $sum: {
              $cond: [
                {
                  $or: [
                    { $eq: ['$cashCollectionStatus', 'Received'] },
                    {
                      $and: [
                        { $eq: ['$paymentStatus', 'Paid'] },
                        {
                          $eq: [
                            { $ifNull: ['$cashCollectionStatus', null] },
                            null,
                          ],
                        },
                      ],
                    },
                  ],
                },
                1,
                0,
              ],
            },
          },
          notReceivedCount: {
            $sum: { $cond: [{ $eq: ['$cashCollectionStatus', 'NotReceived'] }, 1, 0] },
          },
          verifiedSettlementCount: {
            $sum: { $cond: [{ $eq: ['$cashSettlementStatus', 'Verified'] }, 1, 0] },
          },
          disputedSettlementCount: {
            $sum: { $cond: [{ $eq: ['$cashSettlementStatus', 'Disputed'] }, 1, 0] },
          },
        },
      },
    ]),
  ]);
  return {
    data,
    summary: totals[0] ?? {
      collectedAmount: 0,
      outstandingAmount: 0,
      receivedCount: 0,
      notReceivedCount: 0,
      verifiedSettlementCount: 0,
      disputedSettlementCount: 0,
    },
    meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
};

const reconcileCashSettlement = async (
  adminId: string,
  bookingId: string,
  status: 'Verified' | 'Disputed',
  note: string,
  reference?: string,
) => {
  if (!Types.ObjectId.isValid(adminId) || !Types.ObjectId.isValid(bookingId)) {
    throw new AppError(400, 'Invalid administrator or booking ID.');
  }
  const booking = await Booking.findOne({
    _id: bookingId,
    paymentType: 'Individual',
    paymentMethod: 'Cash',
    isDeleted: false,
  });
  if (!booking) throw new AppError(404, 'Cash booking not found.');
  if (
    status === 'Verified' &&
    (booking.paymentStatus !== 'Paid' ||
      booking.cashCollectionStatus !== 'Received')
  ) {
    throw new AppError(
      409,
      'Only worker-reported cash that is recorded as paid can be verified.',
    );
  }
  const updatedAt = new Date();
  const updated = await Booking.findOneAndUpdate(
    {
      _id: booking._id,
      paymentStatus: booking.paymentStatus,
      cashCollectionStatus:
        booking.cashCollectionStatus === undefined
          ? { $exists: false }
          : booking.cashCollectionStatus,
      isDeleted: false,
    },
    {
      $set: {
        cashSettlementStatus: status,
        cashSettlementUpdatedAt: updatedAt,
        cashSettlementUpdatedBy: new Types.ObjectId(adminId),
        cashSettlementReference: reference?.trim() || undefined,
        cashSettlementNote: note.trim(),
      },
      $push: {
        cashSettlementHistory: {
          status,
          actorId: new Types.ObjectId(adminId),
          note: note.trim(),
          ...(reference?.trim() ? { reference: reference.trim() } : {}),
          createdAt: updatedAt,
        },
      },
    },
    { new: true, runValidators: true },
  );
  if (!updated) {
    throw new AppError(409, 'Cash collection changed; refresh and try again.');
  }
  return updated;
};

const createCashReceiptLink = async (customerId: string, bookingId: string) => {
  if (!Types.ObjectId.isValid(customerId) || !Types.ObjectId.isValid(bookingId)) {
    throw new Error('Invalid customer or booking ID');
  }
  if (!config.jwt_access_secret || !config.api_public_url) {
    throw new Error('Receipt links are not configured');
  }
  const booking = await Booking.findOne({
    _id: bookingId,
    customerId,
    paymentType: 'Individual',
    paymentMethod: 'Cash',
    paymentStatus: 'Paid',
    $or: [
      { cashCollectionStatus: 'Received' },
      { cashCollectionStatus: { $exists: false } },
    ],
    isDeleted: false,
  }).select('_id');
  if (!booking) throw new Error('Paid cash receipt was not found for this customer');
  const token = jwt.sign(
    { purpose: 'cash-receipt', bookingId, customerId },
    config.jwt_access_secret,
    { expiresIn: '10m' },
  );
  const publicUrl = new URL(config.api_public_url);
  if (
    publicUrl.protocol !== 'https:' &&
    !(config.NODE_ENV !== 'production' && publicUrl.hostname === 'localhost')
  ) {
    throw new Error('Receipt links must use HTTPS in production');
  }
  const baseUrl = publicUrl.toString().replace(/\/+$/, '');
  return {
    url: `${baseUrl}/api/v1/payment/receipt/${encodeURIComponent(token)}`,
    expiresInSeconds: 600,
  };
};

const getCashReceiptPdf = async (token: string) => {
  if (!config.jwt_access_secret) throw new Error('Receipt links are not configured');
  let payload: jwt.JwtPayload & {
    purpose?: string;
    bookingId?: string;
    customerId?: string;
  };
  try {
    payload = jwt.verify(token, config.jwt_access_secret) as typeof payload;
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      throw new AppError(401, 'Receipt link is invalid or has expired');
    }
    throw error;
  }
  if (
    payload.purpose !== 'cash-receipt' ||
    !payload.bookingId ||
    !payload.customerId
  ) {
    throw new Error('Invalid receipt link');
  }
  const booking = await Booking.findOne({
    _id: payload.bookingId,
    customerId: payload.customerId,
    paymentType: 'Individual',
    paymentMethod: 'Cash',
    paymentStatus: 'Paid',
    $or: [
      { cashCollectionStatus: 'Received' },
      { cashCollectionStatus: { $exists: false } },
    ],
    isDeleted: false,
  })
    .populate('customerId', 'name email')
    .populate('workerId', 'name email')
    .populate('cashCollectionUpdatedByWorker', 'name email')
    .populate('cashCollectionUpdatedByAdmin', 'name email')
    .populate('carId', 'registrationNumber carNumber plateNumber');
  if (!booking) throw new Error('Paid cash receipt was not found for this customer');
  const transaction = await PaymentTransaction.findOne({
    bookingId: booking._id,
    provider: 'Cash',
    status: 'Paid',
  })
    .populate('recordedByWorker', 'name email')
    .populate('recordedBy', 'name email')
    .sort({ verifiedAt: -1, createdAt: -1 });
  if (!transaction) throw new Error('Cash payment transaction was not found');

  const serviceDate = new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeZone: 'Asia/Kolkata',
  }).format(booking.bookingDate);
  const paidAt = new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(transaction.verifiedAt ?? transaction.createdAt);
  const pdf = createCashReceiptPdf({
    receiptId: String(transaction._id),
    bookingId: String(booking._id),
    customerName: readStringField(booking.customerId, 'name') ?? '',
    customerEmail: readStringField(booking.customerId, 'email') ?? '',
    serviceName: booking.serviceNameSnapshot,
    carRegistration:
      readStringField(booking.carId, 'registrationNumber') ??
      readStringField(booking.carId, 'carNumber') ??
      readStringField(booking.carId, 'plateNumber') ??
      '',
    serviceDate,
    serviceTime: booking.bookingTime,
    amount: transaction.amount,
    paidAt,
    collectorName:
      readStringField(booking.cashCollectionUpdatedByWorker, 'name') ??
      readStringField(booking.cashCollectionUpdatedByAdmin, 'name') ??
      readStringField(transaction.recordedByWorker, 'name') ??
      readStringField(transaction.recordedBy, 'name') ??
      '',
  });
  return { pdf, filename: `cash-receipt-${booking._id}.pdf` };
};

const calculateRefundAmounts = (
  transactionAmount: number,
  alreadyRefundedAmount: number,
  requestedAmount?: number,
) => {
  const totalCents = Math.round(transactionAmount * 100);
  const refundedCents = Math.round(alreadyRefundedAmount * 100);
  const remainingCents = totalCents - refundedCents;
  const refundCents =
    requestedAmount === undefined
      ? remainingCents
      : Math.round(requestedAmount * 100);
  if (
    !Number.isSafeInteger(totalCents) ||
    remainingCents <= 0 ||
    refundCents <= 0 ||
    refundCents > remainingCents
  ) {
    throw new AppError(400, 'Refund amount must be greater than zero and no more than the remaining paid amount.');
  }
  const newRefundedCents = refundedCents + refundCents;
  return {
    refundAmount: refundCents / 100,
    newRefundedAmount: newRefundedCents / 100,
    fullyRefunded: newRefundedCents === totalCents,
  };
};

const refundPayment = async (
  adminId: string,
  transactionId: string,
  reason: string,
  refundReference?: string,
  requestedAmount?: number,
) => {
  if (
    !Types.ObjectId.isValid(transactionId) ||
    !Types.ObjectId.isValid(adminId)
  ) {
    throw new Error('Invalid transaction or admin ID');
  }
  let transaction = await PaymentTransaction.findById(transactionId).select(
    '+bookingCheckoutBatchId',
  );
  if (!transaction) throw new Error('Payment transaction not found');
  if (currentTenantContext()?.societyIds) {
    const linkedRecord = transaction.bookingId
      ? await Booking.exists({ _id: transaction.bookingId })
      : transaction.membershipId
        ? await Membership.exists({ _id: transaction.membershipId })
        : null;
    if (!linkedRecord) throw new AppError(404, 'Payment transaction not found');
  }
  if (transaction.status === 'Refunded') {
    if (transaction.refundAttempt) {
      await PaymentTransaction.updateOne(
        {
          _id: transaction._id,
          'refundAttempt.idempotencyKey':
            transaction.refundAttempt.idempotencyKey,
        },
        { $unset: { refundAttempt: 1 } },
      );
    }
    return transaction;
  }
  if (transaction.status !== 'Paid') {
    throw new Error('Only paid transactions can be refunded');
  }
  if (transaction.purpose === 'WalletRecharge') {
    throw new AppError(400, 'Wallet recharges cannot be refunded from this screen.');
  }
  if (
    !transaction.refundAttempt &&
    !['Stripe', 'Wallet'].includes(transaction.provider) &&
    !refundReference?.trim()
  ) {
    throw new Error(
      'Enter the cash/UPI refund reference before recording a refund',
    );
  }

  let booking;
  let membership;
  if (transaction.bookingId) {
    booking = await Booking.findOne({
      _id: transaction.bookingId,
      status: { $nin: ['Cancelled', 'InProgress'] },
      isDeleted: false,
    });
    if (!booking) {
      throw new Error(
        'In-progress, cancelled, or deleted bookings cannot be refunded',
      );
    }
  } else if (transaction.membershipId) {
    membership = await Membership.findOne({
      _id: transaction.membershipId,
      status: 'Active',
      paymentStatus: 'Paid',
      usedWashes: 0,
      reservedWashes: 0,
      isDeleted: false,
    });
    if (!membership) {
      throw new Error(
        'Only unused memberships with no reserved washes can be refunded',
      );
    }
  }

  let attempt = transaction.refundAttempt;
  if (!attempt) {
    const alreadyRefundedAmount = transaction.refundedAmount ?? 0;
    const amounts = calculateRefundAmounts(
      transaction.amount,
      alreadyRefundedAmount,
      requestedAmount,
    );
    if (membership && !amounts.fullyRefunded) {
      throw new AppError(400, 'Membership payments must be refunded in full.');
    }
    const idempotencyKey = `refund-${transaction._id}-${Math.round(amounts.newRefundedAmount * 100)}`;
    const refundClaimFilter: Record<string, unknown> = {
      _id: transaction._id,
      status: 'Paid',
      refundAttempt: { $exists: false },
    };
    if (alreadyRefundedAmount === 0) {
      refundClaimFilter.$or = [
        { refundedAmount: 0 },
        { refundedAmount: { $exists: false } },
      ];
    } else {
      refundClaimFilter.refundedAmount = alreadyRefundedAmount;
    }
    const claimed = await PaymentTransaction.findOneAndUpdate(
      refundClaimFilter,
      {
        $set: {
          refundAttempt: {
            idempotencyKey,
            amount: amounts.refundAmount,
            totalRefundedAmount: amounts.newRefundedAmount,
            reason: reason.trim(),
            reference: refundReference?.trim(),
            refundedBy: new Types.ObjectId(adminId),
            createdAt: new Date(),
          },
        },
      },
      { new: true, runValidators: true },
    );
    if (!claimed?.refundAttempt) {
      const current = await PaymentTransaction.findById(transaction._id);
      if (current?.status === 'Refunded') return current;
      if (current?.refundAttempt) {
        attempt = current.refundAttempt;
      } else {
        throw new AppError(409, 'Another refund is already being processed.');
      }
    } else {
      transaction = claimed;
      attempt = claimed.refundAttempt;
    }
  }

  if (membership && attempt.totalRefundedAmount < transaction.amount) {
    throw new AppError(400, 'Membership payments must be refunded in full.');
  }
  const refundAmount = attempt.amount;
  const newRefundedAmount = attempt.totalRefundedAmount;
  const fullyRefunded =
    Math.round(newRefundedAmount * 100) >= Math.round(transaction.amount * 100);
  const previouslyRefundedAmount = Math.round(
    (newRefundedAmount - refundAmount) * 100,
  ) / 100;
  let providerRefundReference = refundReference?.trim();
  if (transaction.provider === 'Stripe') {
    if (!transaction.stripePaymentIntentId) {
      throw new Error('Stripe payment intent is unavailable for this refund');
    }
    const refund = await stripeClient().refunds.create(
      {
        payment_intent: transaction.stripePaymentIntentId,
        amount: Math.round(refundAmount * 100),
        reason: 'requested_by_customer',
        metadata: {
          paymentTransactionId: String(transaction._id),
          refundTotal: String(newRefundedAmount),
        },
      },
      {
        idempotencyKey: attempt.idempotencyKey,
      },
    );
    providerRefundReference = refund.id;
  } else if (transaction.provider === 'Wallet') {
    await WalletService.refundWalletPayment(
      transaction._id,
      refundAmount,
      newRefundedAmount,
    );
    providerRefundReference = `WALLET-${transaction._id}-${Math.round(newRefundedAmount * 100)}`;
  } else if (!attempt.reference) {
    throw new Error(
      'Enter the cash/UPI refund reference before recording a refund',
    );
  } else {
    providerRefundReference = attempt.reference;
  }

  const refundedAt = new Date();
  const updatedTransaction = await PaymentTransaction.findOneAndUpdate(
    {
      _id: transaction._id,
      status: 'Paid',
      'refundAttempt.idempotencyKey': attempt.idempotencyKey,
      ...(previouslyRefundedAmount > 0
        ? { refundedAmount: previouslyRefundedAmount }
        : {
            $or: [
              { refundedAmount: 0 },
              { refundedAmount: { $exists: false } },
            ],
          }),
    },
    {
      $set: {
        status: fullyRefunded ? 'Refunded' : 'Paid',
        refundedAt,
        refundedAmount: newRefundedAmount,
        refundReference: providerRefundReference,
        refundReason: attempt.reason,
        refundedBy: attempt.refundedBy,
        ...(transaction.refundRequestStatus === 'Pending'
          ? {
              refundRequestStatus: 'Approved',
              refundRequestDecisionReason: attempt.reason,
              refundRequestReviewedAt: new Date(),
              refundRequestReviewedBy: attempt.refundedBy,
            }
          : {}),
      },
      $push: {
        refundHistory: {
          amount: refundAmount,
          reference: providerRefundReference,
          reason: attempt.reason,
          refundedBy: attempt.refundedBy,
          createdAt: refundedAt,
        },
      },
      $unset: { checkoutLockKey: 1, refundAttempt: 1 },
    },
    { new: true },
  );
  if (!updatedTransaction) {
    const current = await PaymentTransaction.findById(transaction._id);
    if (current && (current.refundedAmount ?? 0) >= newRefundedAmount) {
      await PaymentTransaction.updateOne(
        {
          _id: transaction._id,
          'refundAttempt.idempotencyKey': attempt.idempotencyKey,
        },
        { $unset: { refundAttempt: 1 } },
      );
      return current;
    }
    throw new Error('Payment was refunded by another request');
  }

  if (fullyRefunded && booking) {
    await Booking.updateOne(
      { _id: booking._id, paymentStatus: 'Paid' },
      { $set: { paymentStatus: 'Refunded', status: 'Cancelled' } },
    );
    await releaseBookingSlot(booking.slotId);
  } else if (fullyRefunded && membership) {
    await Membership.updateOne(
      { _id: membership._id, paymentStatus: 'Paid' },
      { $set: { paymentStatus: 'Refunded', status: 'Cancelled' } },
    );
  }
  await NotificationService.sendCustomerPaymentEmail(
    transaction.customerId,
    fullyRefunded ? 'CarWash payment refunded' : 'CarWash partial refund issued',
    `INR ${refundAmount} was refunded. Total refunded: INR ${newRefundedAmount} of INR ${transaction.amount}. Reference: ${providerRefundReference}.`,
  );
  if (booking) {
    await NotificationService.notifyBookingEvent(
      String(booking._id),
      'payment.refunded',
      { id: adminId, role: 'ADMIN' },
      `${transaction._id}:${newRefundedAmount}`,
    );
  }
  return updatedTransaction;
};

const requestPaymentRefund = async (
  customerId: string,
  transactionId: string,
  reason: string,
) => {
  if (
    !Types.ObjectId.isValid(customerId) ||
    !Types.ObjectId.isValid(transactionId)
  ) {
    throw new AppError(400, 'Invalid customer or transaction ID.');
  }
  const transaction = await PaymentTransaction.findOne({
    _id: transactionId,
    customerId,
  });
  if (!transaction) {
    throw new AppError(404, 'Payment transaction not found.');
  }
  if (transaction.status !== 'Paid') {
    throw new AppError(409, 'Only paid transactions can be submitted for refund.');
  }
  if (transaction.purpose === 'WalletRecharge') {
    throw new AppError(400, 'Wallet top-ups cannot be requested from this screen.');
  }
  if (transaction.refundRequestStatus === 'Pending') return transaction;
  if (transaction.refundRequestStatus === 'Approved') {
    throw new AppError(409, 'A refund has already been approved for this payment.');
  }

  const updated = await PaymentTransaction.findOneAndUpdate(
    {
      _id: transaction._id,
      customerId: transaction.customerId,
      status: 'Paid',
      refundRequestStatus: { $ne: 'Pending' },
    },
    {
      $set: {
        refundRequestStatus: 'Pending',
        refundRequestedAt: new Date(),
        refundRequestReason: reason.trim(),
        refundRequestDecisionReason: null,
        refundRequestReviewedAt: null,
        refundRequestReviewedBy: null,
      },
    },
    { new: true, runValidators: true },
  );
  if (updated) return updated;

  const current = await PaymentTransaction.findOne({
    _id: transaction._id,
    customerId: transaction.customerId,
  });
  if (current?.refundRequestStatus === 'Pending') return current;
  throw new AppError(409, 'The payment changed; refresh and try again.');
};

const rejectPaymentRefundRequest = async (
  adminId: string,
  transactionId: string,
  reason: string,
) => {
  if (
    !Types.ObjectId.isValid(adminId) ||
    !Types.ObjectId.isValid(transactionId)
  ) {
    throw new AppError(400, 'Invalid administrator or transaction ID.');
  }
  const transaction = await PaymentTransaction.findOneAndUpdate(
    {
      _id: transactionId,
      status: 'Paid',
      refundRequestStatus: 'Pending',
    },
    {
      $set: {
        refundRequestStatus: 'Rejected',
        refundRequestDecisionReason: reason.trim(),
        refundRequestReviewedAt: new Date(),
        refundRequestReviewedBy: new Types.ObjectId(adminId),
      },
    },
    { new: true, runValidators: true },
  );
  if (!transaction) {
    throw new AppError(409, 'No pending refund request exists for this payment.');
  }
  await NotificationService.sendCustomerPaymentEmail(
    transaction.customerId,
    'Refund request reviewed',
    `Your refund request was not approved. Reason: ${reason.trim()}`,
  );
  if (transaction.bookingId) {
    await NotificationService.notifyBookingEvent(
      String(transaction.bookingId),
      'payment.refund_rejected',
      { id: adminId, role: 'ADMIN' },
      String(transaction._id),
    );
  }
  return transaction;
};

const failBookingCheckoutBatchForSession = async (
  session: Stripe.Checkout.Session,
) => {
  const batch = await BookingCheckoutBatch.findOne({
    stripeSessionId: session.id,
    status: 'Pending',
  });
  if (!batch) return false;
  await releaseBookingCheckoutBatch(batch);
  const transactions = await PaymentTransaction.find({
    bookingCheckoutBatchId: batch._id,
  }).select('+bookingCheckoutBatchId');
  for (const transaction of transactions) {
    await NotificationService.notifyBookingEvent(
      String(transaction.bookingId),
      'payment.failed',
      {role: 'SYSTEM'},
      String(transaction._id),
    );
  }
  return true;
};

const reconcileBookingCheckoutBatchRefund = async (
  batch: InstanceType<typeof BookingCheckoutBatch>,
  charge: Stripe.Charge,
  paymentIntentId: string,
) => {
  const transactions = await PaymentTransaction.find({
    bookingCheckoutBatchId: batch._id,
    provider: 'Stripe',
  }).select('+bookingCheckoutBatchId');
  if (
    batch.status === 'Refunded' &&
    transactions.every(transaction => transaction.status === 'Refunded')
  ) {
    return;
  }

  const refunds: Stripe.Refund[] = [];
  let startingAfter: string | undefined;
  let hasMore = true;
  while (hasMore) {
    const page = await stripeClient().refunds.list({
      payment_intent: paymentIntentId,
      limit: 100,
      ...(startingAfter ? {starting_after: startingAfter} : {}),
    });
    refunds.push(...page.data);
    hasMore = page.has_more;
    if (!hasMore) continue;
    const lastRefund = page.data[page.data.length - 1];
    if (!lastRefund) {
      throw new AppError(409, 'Stripe refund records are incomplete.');
    }
    startingAfter = lastRefund.id;
  }

  const transactionMap = new Map(
    transactions.map(transaction => [String(transaction._id), transaction]),
  );
  const refundAmounts = new Map<string, number>();
  let batchRefundAmount = 0;
  let recordedRefundAmount = 0;
  for (const refund of refunds) {
    if (refund.status !== 'succeeded') continue;
    recordedRefundAmount += refund.amount;
    if (
      refund.metadata?.bookingCheckoutBatchId === String(batch._id)
    ) {
      batchRefundAmount += refund.amount;
      continue;
    }
    const transactionId = refund.metadata?.paymentTransactionId;
    if (!transactionId || !transactionMap.has(transactionId)) {
      throw new AppError(
        409,
        'Stripe range refund cannot be matched to a booking.',
      );
    }
    refundAmounts.set(
      transactionId,
      (refundAmounts.get(transactionId) ?? 0) + refund.amount,
    );
  }
  if (recordedRefundAmount !== charge.amount_refunded) {
    throw new AppError(409, 'Stripe refund records are still being reconciled.');
  }

  if (batchRefundAmount > 0) {
    if (batchRefundAmount !== Math.round(batch.amount * 100)) {
      throw new AppError(409, 'Stripe range refund amount is incomplete.');
    }
    await Booking.updateMany(
      {paymentReference: batch.stripeSessionId, customerId: batch.customerId},
      {
        $set: {paymentStatus: 'Pending'},
        $unset: {paymentReference: 1},
      },
    );
    await PaymentTransaction.updateMany(
      {bookingCheckoutBatchId: batch._id},
      {
        $set: {
          status: 'Refunded',
          stripePaymentIntentId: paymentIntentId,
          verifiedAt: new Date(),
          refundedAt: new Date(),
          refundedAmount: batch.amount,
          refundReference: charge.id,
          refundReason: 'Range checkout refunded',
        },
        $unset: {checkoutLockKey: 1},
      },
    );
    batch.status = 'Refunded';
    batch.checkoutLockKey = undefined;
    await batch.save();
    return;
  }

  for (const [transactionId, totalRefundedCents] of refundAmounts) {
    const payment = transactionMap.get(transactionId)!;
    const previousRefundedCents = Math.round(
      (payment.refundedAmount ??
        (payment.status === 'Refunded' ? payment.amount : 0)) * 100,
    );
    const paymentAmountCents = Math.round(payment.amount * 100);
    if (
      totalRefundedCents <= previousRefundedCents ||
      totalRefundedCents > paymentAmountCents
    ) {
      if (totalRefundedCents <= previousRefundedCents) continue;
      throw new AppError(409, 'Stripe refund exceeds the booking payment.');
    }
    const fullyRefunded = totalRefundedCents === paymentAmountCents;
    const refundAmount = (totalRefundedCents - previousRefundedCents) / 100;
    const updated = await PaymentTransaction.findOneAndUpdate(
      {
        _id: payment._id,
        status: payment.status,
        ...(previousRefundedCents
          ? {refundedAmount: previousRefundedCents / 100}
          : {
              $or: [
                {refundedAmount: 0},
                {refundedAmount: {$exists: false}},
              ],
            }),
      },
      {
        $set: {
          status: fullyRefunded ? 'Refunded' : 'Paid',
          refundedAt: new Date(),
          refundedAmount: totalRefundedCents / 100,
          refundReference: charge.id,
          refundReason: 'Refund recorded through Stripe',
        },
        $push: {
          refundHistory: {
            amount: refundAmount,
            reference: charge.id,
            reason: 'Refund recorded through Stripe',
            createdAt: new Date(),
          },
        },
        $unset: {checkoutLockKey: 1},
      },
      {new: true},
    );
    if (!updated) {
      throw new AppError(409, 'Stripe range refund reconciliation is being retried.');
    }
    if (fullyRefunded && payment.bookingId) {
      await Booking.updateOne(
        {_id: payment.bookingId, paymentStatus: 'Paid'},
        {$set: {paymentStatus: 'Refunded', status: 'Cancelled'}},
      );
      const booking = await Booking.findById(payment.bookingId).select('slotId');
      await releaseBookingSlot(booking?.slotId);
    }
    if (payment.customerId) {
      await NotificationService.sendCustomerPaymentEmail(
        payment.customerId,
        fullyRefunded
          ? 'CarWash payment refunded'
          : 'CarWash partial refund issued',
        `INR ${refundAmount} was refunded. Total refunded: INR ${
          totalRefundedCents / 100
        } of INR ${payment.amount}. Reference: ${charge.id}.`,
      );
    }
    if (payment.bookingId) {
      await NotificationService.notifyBookingEvent(
        String(payment.bookingId),
        'payment.refunded',
        {role: 'SYSTEM'},
        `${payment._id}:${totalRefundedCents}`,
      );
    }
  }

  const refreshedTransactions = await PaymentTransaction.find({
    bookingCheckoutBatchId: batch._id,
  });
  if (refreshedTransactions.every(transaction => transaction.status === 'Refunded')) {
    batch.status = 'Refunded';
    batch.checkoutLockKey = undefined;
    await batch.save();
  }
};

const handleStripeWebhookEvent = async (event: Stripe.Event) => {
  if (
    event.type === 'checkout.session.completed' ||
    event.type === 'checkout.session.async_payment_succeeded'
  ) {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.payment_status === 'paid') {
      await applyPaidCheckoutSession(session);
    }
  } else if (event.type === 'checkout.session.expired') {
    const session = event.data.object as Stripe.Checkout.Session;
    if (await failBookingCheckoutBatchForSession(session)) return;
    const transaction = await PaymentTransaction.findOneAndUpdate(
      { stripeSessionId: session.id, status: 'Pending' },
      {
        $set: { status: 'Failed' },
        $unset: { checkoutLockKey: 1 },
      },
      { new: true },
    );
    if (transaction?.membershipId) {
      await Membership.updateOne(
        {
          _id: transaction.membershipId,
          status: 'Pending',
          paymentStatus: 'Pending',
          isDeleted: false,
        },
        { $set: { paymentStatus: 'Failed' } },
      );
    }
    if (transaction?.bookingId) {
      await NotificationService.notifyBookingEvent(
        String(transaction.bookingId),
        'payment.failed',
        { role: 'SYSTEM' },
        String(transaction._id),
      );
    }
  } else if (event.type === 'checkout.session.async_payment_failed') {
    const session = event.data.object as Stripe.Checkout.Session;
    if (await failBookingCheckoutBatchForSession(session)) return;
    const transaction = await PaymentTransaction.findOneAndUpdate(
      { stripeSessionId: session.id, status: 'Pending' },
      {
        $set: { status: 'Failed' },
        $unset: { checkoutLockKey: 1 },
      },
      { new: true },
    );
    if (transaction?.membershipId) {
      await Membership.updateOne(
        {
          _id: transaction.membershipId,
          status: 'Pending',
          paymentStatus: 'Pending',
          isDeleted: false,
        },
        { $set: { paymentStatus: 'Failed' } },
      );
    }
    if (transaction?.bookingId) {
      await NotificationService.notifyBookingEvent(
        String(transaction.bookingId),
        'payment.failed',
        { role: 'SYSTEM' },
        String(transaction._id),
      );
    }
  } else if (event.type === 'charge.refunded') {
    const charge = event.data.object as Stripe.Charge;
    const paymentIntentId =
      typeof charge.payment_intent === 'string'
        ? charge.payment_intent
        : charge.payment_intent?.id;
    if (paymentIntentId && charge.amount_refunded > 0) {
      const bookingBatch = await BookingCheckoutBatch.findOne({
        stripePaymentIntentId: paymentIntentId,
        checkoutMethod: {$in: ['Stripe', 'UPI']},
      });
      if (bookingBatch) {
        await reconcileBookingCheckoutBatchRefund(
          bookingBatch,
          charge,
          paymentIntentId,
        );
        return;
      }
      const payment = await PaymentTransaction.findOne({
        stripePaymentIntentId: paymentIntentId,
        provider: 'Stripe',
        status: { $in: ['Paid', 'Refunded'] },
      });
      if (!payment) return;
      if (Math.round(payment.amount * 100) !== charge.amount) {
        throw new AppError(409, 'Stripe refund amount does not match the payment.');
      }
      const totalRefundedAmount = Math.min(
        payment.amount,
        charge.amount_refunded / 100,
      );
      const alreadyRefundedAmount =
        payment.refundedAmount ??
        (payment.status === 'Refunded' ? payment.amount : 0);
      if (totalRefundedAmount <= alreadyRefundedAmount) return;

      if (payment.purpose === 'WalletRecharge') {
        const refundAmount = totalRefundedAmount - alreadyRefundedAmount;
        const refund = await WalletService.applyWalletRechargeRefund(
          payment._id,
          refundAmount,
          totalRefundedAmount,
          charge.id,
        );
        if (refund) {
          await NotificationService.sendCustomerPaymentEmail(
            refund.customerId,
            'CarWash wallet top-up refund',
            `INR ${refund.amount} of your wallet top-up was refunded. Total refunded: INR ${refund.totalRefundedAmount}. Reference: ${charge.id}.`,
          );
        }
        return;
      }

      const fullyRefunded =
        Math.round(totalRefundedAmount * 100) >=
        Math.round(payment.amount * 100);
      let reconciliationPayment = payment;
      let refundAmount = 0;
      let transaction: typeof payment | null = null;
      for (let retry = 0; retry < 3 && !transaction; retry += 1) {
        const previousRefundedAmount =
          reconciliationPayment.refundedAmount ??
          (reconciliationPayment.status === 'Refunded'
            ? reconciliationPayment.amount
            : 0);
        if (totalRefundedAmount <= previousRefundedAmount) return;
        refundAmount = totalRefundedAmount - previousRefundedAmount;
        const refundUpdate: Record<string, unknown> = {
          status: fullyRefunded ? 'Refunded' : 'Paid',
          refundedAt: new Date(),
          refundedAmount: totalRefundedAmount,
          refundReference: charge.id,
          refundReason: 'Refund recorded through Stripe',
          ...(reconciliationPayment.refundRequestStatus === 'Pending'
            ? {
                refundRequestStatus: 'Approved',
                refundRequestDecisionReason: 'Refund recorded through Stripe',
                refundRequestReviewedAt: new Date(),
                refundRequestReviewedBy: null,
              }
            : {}),
        };
        transaction = await PaymentTransaction.findOneAndUpdate(
          {
            _id: reconciliationPayment._id,
            status: reconciliationPayment.status,
            ...(previousRefundedAmount > 0
              ? { refundedAmount: previousRefundedAmount }
              : {
                  $or: [
                    { refundedAmount: 0 },
                    { refundedAmount: { $exists: false } },
                  ],
                }),
          },
          {
            $set: refundUpdate,
            $push: {
              refundHistory: {
                amount: refundAmount,
                reference: charge.id,
                reason: 'Refund recorded through Stripe',
                createdAt: new Date(),
              },
            },
            $unset: { checkoutLockKey: 1 },
          },
          { new: true },
        );
        if (!transaction) {
          const current = await PaymentTransaction.findById(payment._id);
          if (!current) return;
          reconciliationPayment = current;
        }
      }
      if (!transaction) {
        throw new AppError(409, 'Stripe refund reconciliation is being retried.');
      }
      if (fullyRefunded && transaction.bookingId) {
        await Booking.updateOne(
          { _id: transaction.bookingId, paymentStatus: 'Paid' },
          { $set: { paymentStatus: 'Refunded', status: 'Cancelled' } },
        );
        const booking = await Booking.findById(transaction.bookingId).select('slotId');
        await releaseBookingSlot(booking?.slotId);
      } else if (fullyRefunded && transaction.membershipId) {
        await Membership.updateOne(
          { _id: transaction.membershipId, paymentStatus: 'Paid' },
          { $set: { paymentStatus: 'Refunded', status: 'Cancelled' } },
        );
      }
      if (transaction.customerId) {
        await NotificationService.sendCustomerPaymentEmail(
          transaction.customerId,
          fullyRefunded
            ? 'CarWash payment refunded'
            : 'CarWash partial refund issued',
          `INR ${refundAmount} was refunded. Total refunded: INR ${totalRefundedAmount} of INR ${transaction.amount}. Reference: ${charge.id}.`,
        );
      }
      if (transaction.bookingId) {
        await NotificationService.notifyBookingEvent(
          String(transaction.bookingId),
          'payment.refunded',
          { role: 'SYSTEM' },
          `${transaction._id}:${totalRefundedAmount}`,
        );
      }
    }
  }
};

const releaseBookingSlot = async (slotId?: Types.ObjectId | string) => {
  if (!slotId) return;
  await Slot.updateOne(
    { _id: slotId, isBooked: 'booked' },
    { $set: { isBooked: 'available' } },
  );
};

export const StripePaymentService = {
  stripeClient,
  createBookingCheckout,
  createBookingsCheckout,
  createMembershipCheckout,
  createWalletRechargeCheckout,
  getWallet: WalletService.getWallet,
  redeemLoyaltyPoints: WalletService.redeemLoyaltyPoints,
  payBookingWithWallet: WalletService.payBookingWithWallet,
  confirmBookingCheckout,
  recordOfflineBookingPayment,
  recordOfflineMembershipPayment,
  listPaymentTransactions,
  listCustomerPaymentTransactions,
  listCashCollections,
  reconcileCashSettlement,
  createCashReceiptLink,
  getCashReceiptPdf,
  refundPayment,
  requestPaymentRefund,
  rejectPaymentRefundRequest,
  calculateRefundAmounts,
  handleStripeWebhookEvent,
  applyPaidCheckoutSession,
};
