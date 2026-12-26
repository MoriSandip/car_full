import { Types } from 'mongoose';
import Booking from '../Booking/booking.model';
import { AamarpayAttempt } from './aamarpayAttempt.model';
import { initiatePayment, VerifyPayment } from './payment.utils';

const amrPayPayment = async (input: {
  userId: string;
  email: string;
  bookingIds: string[];
}) => {
  if (!Types.ObjectId.isValid(input.userId)) {
    throw new Error('Invalid authenticated user.');
  }
  const bookingIds = [...new Set(input.bookingIds)].filter((id) =>
    Types.ObjectId.isValid(id),
  );
  if (bookingIds.length !== input.bookingIds.length) {
    throw new Error('Invalid booking ID.');
  }

  const bookings = await Booking.find({
    _id: {$in: bookingIds.map((id) => new Types.ObjectId(id))},
    customerId: new Types.ObjectId(input.userId),
    paymentStatus: 'Pending',
  });
  if (bookings.length !== bookingIds.length) {
    throw new Error('One or more bookings are unavailable for payment.');
  }

  const totalPrice = bookings.reduce(
    (sum, booking) => sum + Number(booking.amountPayable || 0),
    0,
  );
  const totalHoursInDecimal = bookings.reduce(
    (sum, booking) => sum + Number(booking.serviceDurationSnapshot || 0),
    0,
  ) / 60;
  if (!Number.isFinite(totalPrice) || totalPrice <= 0) {
    throw new Error('Invalid booking amount.');
  }

  const tranId = `CW-${Date.now()}-${new Types.ObjectId().toString().slice(-10)}`;
  await AamarpayAttempt.create({
    tranId,
    userId: input.userId,
    email: input.email,
    bookingIds,
    amount: totalPrice,
    totalHoursInDecimal,
    status: 'pending',
  });

  return initiatePayment({
    totalPrice,
    totalHoursInDecimal,
    tranId,
    user: {userId: input.userId, email: input.email},
  });
};

const afterPaymentPageDB = async (tnxId: string) => {
  const result = await VerifyPayment(tnxId);
  const attempt = await AamarpayAttempt.findOne({tranId: tnxId});
  if (!attempt) {
    throw new Error('Payment attempt was not found.');
  }
  if (result?.pay_status === 'Successful') {
    attempt.status = 'paid';
    await attempt.save();
  }
  return result;
};

export const createPaymentLinkService = {
  amrPayPayment,
  afterPaymentPageDB,
};
