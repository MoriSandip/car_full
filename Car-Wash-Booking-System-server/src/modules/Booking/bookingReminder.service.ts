import { Types, type HydratedDocument } from 'mongoose';
import Booking from './booking.model';
import { Customer } from '../Customer/customer.model';
import { NotificationService } from '../Notification/notification.service';
import {
  RecurringBookingReminder,
  type IRecurringBookingReminder,
} from './recurringBookingReminder.model';
import {
  getDateOnly,
  getIndiaAppointmentTime,
  getNextMonthlyOccurrence,
} from './bookingReminder.utils';

const reminderLeadMs = 24 * 60 * 60 * 1000;
const schedulerWindowMs = 5 * 60 * 1000;
const claimTimeoutMs = 10 * 60 * 1000;

const formatIndiaDate = (date: Date) =>
  new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'full',
    timeZone: 'Asia/Kolkata',
  }).format(date);

const createMonthlyBookingReminder = async (
  customerId: string,
  bookingId: string,
  endDate: Date | string,
) => {
  const booking = await Booking.findOne({
    _id: bookingId,
    customerId,
    isDeleted: false,
    status: { $ne: 'Cancelled' },
  });
  if (!booking) throw new Error('Booking not found');

  const now = new Date();
  const dayOfMonth = booking.bookingDate.getUTCDate();
  const nextOccurrenceDate = getNextMonthlyOccurrence(
    booking.bookingDate,
    booking.bookingTime,
    now,
  );
  const parsedEndDate =
    endDate instanceof Date ? endDate : new Date(endDate);
  if (Number.isNaN(parsedEndDate.getTime())) {
    throw new Error('Choose a valid end date for monthly reminders');
  }
  const normalizedEndDate = getDateOnly(parsedEndDate);
  if (normalizedEndDate < nextOccurrenceDate) {
    throw new Error(
      'End date must include at least one future monthly reminder',
    );
  }

  const reminder = await RecurringBookingReminder.findOneAndUpdate(
    { sourceBookingId: booking._id },
    {
      $set: {
        customerId: new Types.ObjectId(customerId),
        societyId: booking.societyId,
        serviceNameSnapshot: booking.serviceNameSnapshot,
        bookingTime: booking.bookingTime,
        dayOfMonth,
        endDate: normalizedEndDate,
        nextOccurrenceDate,
        nextReminderAt: new Date(
          getIndiaAppointmentTime(
            nextOccurrenceDate,
            booking.bookingTime,
          ).getTime() - reminderLeadMs,
        ),
        status: 'Active',
        reminderClaimedAt: null,
      },
      $setOnInsert: { sourceBookingId: booking._id },
    },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
  );
  return reminder;
};

const getMonthlyBookingReminders = async (customerId: string) =>
  RecurringBookingReminder.find({ customerId }).sort({ createdAt: -1 });

const cancelMonthlyBookingReminder = async (
  customerId: string,
  reminderId: string,
) => {
  const reminder = await RecurringBookingReminder.findOneAndUpdate(
    { _id: reminderId, customerId, status: 'Active' },
    { $set: { status: 'Cancelled', reminderClaimedAt: null } },
    { new: true, runValidators: true },
  );
  if (!reminder) throw new Error('Active monthly reminder not found');
  return reminder;
};

const advanceMonthlyReminder = async (
  reminder: HydratedDocument<IRecurringBookingReminder>,
  claimedAt: Date,
  nextOccurrenceDate: Date,
) => {
  const update =
    nextOccurrenceDate > getDateOnly(reminder.endDate)
      ? {
          $set: { status: 'Completed' as const },
          $unset: { reminderClaimedAt: 1 },
        }
      : {
          $set: {
            nextOccurrenceDate,
            nextReminderAt: new Date(
              getIndiaAppointmentTime(
                nextOccurrenceDate,
                reminder.bookingTime,
              ).getTime() - reminderLeadMs,
            ),
          },
          $unset: { reminderClaimedAt: 1 },
        };
  await RecurringBookingReminder.updateOne(
    { _id: reminder._id, reminderClaimedAt: claimedAt },
    update,
  );
};

const runDueReminders = async (now = new Date()) => {
  const windowEnd = new Date(now.getTime() + schedulerWindowMs);
  const bookingWindowStart = new Date(
    now.getTime() + reminderLeadMs - schedulerWindowMs,
  );
  const bookingWindowEnd = new Date(now.getTime() + reminderLeadMs);
  const bookingDateStart = new Date(bookingWindowStart);
  bookingDateStart.setUTCHours(0, 0, 0, 0);
  bookingDateStart.setUTCDate(bookingDateStart.getUTCDate() - 1);
  const bookingDateEnd = new Date(bookingWindowEnd);
  bookingDateEnd.setUTCHours(23, 59, 59, 999);
  bookingDateEnd.setUTCDate(bookingDateEnd.getUTCDate() + 1);
  const bookingCandidates = await Booking.find({
    bookingDate: { $gte: bookingDateStart, $lte: bookingDateEnd },
    status: { $in: ['Pending', 'Confirmed'] },
    isDeleted: false,
    reminder24hSentAt: null,
  })
    .select(
      '_id customerId bookingDate bookingTime serviceNameSnapshot reminder24hSentAt',
    )
    .limit(1000);

  let bookingRemindersSent = 0;
  let monthlyPromptsSent = 0;
  let failures = 0;

  for (const candidate of bookingCandidates) {
    const appointmentAt = getIndiaAppointmentTime(
      candidate.bookingDate,
      candidate.bookingTime,
    );
    if (
      appointmentAt < bookingWindowStart ||
      appointmentAt > bookingWindowEnd
    ) {
      continue;
    }

    const claimedAt = new Date();
    const claimedBooking = await Booking.findOneAndUpdate(
      {
        _id: candidate._id,
        status: { $in: ['Pending', 'Confirmed'] },
        isDeleted: false,
        reminder24hSentAt: null,
        $or: [
          { reminder24hClaimedAt: null },
          {
            reminder24hClaimedAt: {
              $lt: new Date(claimedAt.getTime() - claimTimeoutMs),
            },
          },
        ],
      },
      { $set: { reminder24hClaimedAt: claimedAt } },
      { new: true },
    );
    if (!claimedBooking) continue;

    try {
      const customer = await Customer.findById(
        claimedBooking.customerId,
      ).select('email');
      await NotificationService.sendNotificationEmailOrThrow(
        customer?.email,
        'Your car wash is tomorrow',
        `Reminder: your ${claimedBooking.serviceNameSnapshot} is scheduled for ${formatIndiaDate(
          claimedBooking.bookingDate,
        )} at ${claimedBooking.bookingTime} (India time).`,
      );
      await Booking.updateOne(
        { _id: claimedBooking._id, reminder24hClaimedAt: claimedAt },
        {
          $set: { reminder24hSentAt: new Date() },
          $unset: { reminder24hClaimedAt: 1 },
        },
      );
      bookingRemindersSent += 1;
    } catch (error) {
      await Booking.updateOne(
        { _id: claimedBooking._id, reminder24hClaimedAt: claimedAt },
        { $set: { reminder24hClaimedAt: null } },
      );
      failures += 1;
      console.error(
        `Booking reminder failed for ${String(claimedBooking._id)}: ${
          error instanceof Error ? error.message : 'Unknown error'
        }`,
      );
    }
  }

  const dueMonthlyReminders = await RecurringBookingReminder.find({
    status: 'Active',
    nextReminderAt: { $lte: windowEnd },
  })
    .sort({ nextReminderAt: 1 })
    .limit(1000);

  for (const candidate of dueMonthlyReminders) {
    const claimedAt = new Date();
    const reminder = await RecurringBookingReminder.findOneAndUpdate(
      {
        _id: candidate._id,
        status: 'Active',
        nextReminderAt: { $lte: windowEnd },
        $or: [
          { reminderClaimedAt: null },
          {
            reminderClaimedAt: {
              $lt: new Date(claimedAt.getTime() - claimTimeoutMs),
            },
          },
        ],
      },
      { $set: { reminderClaimedAt: claimedAt } },
      { new: true },
    );
    if (!reminder) continue;

    try {
      const nextOccurrenceDate = getNextMonthlyOccurrence(
        reminder.nextOccurrenceDate,
        reminder.bookingTime,
        now,
        reminder.dayOfMonth,
      );
      if (
        getIndiaAppointmentTime(
          reminder.nextOccurrenceDate,
          reminder.bookingTime,
        ) <= now
      ) {
        await advanceMonthlyReminder(reminder, claimedAt, nextOccurrenceDate);
        continue;
      }

      const customer = await Customer.findById(reminder.customerId).select(
        'name email',
      );
      await NotificationService.sendNotificationEmailOrThrow(
        customer?.email,
        'Time to book your monthly car wash',
        `Hi ${customer?.name || 'there'}, it is time to book your ${
          reminder.serviceNameSnapshot
        } for ${formatIndiaDate(reminder.nextOccurrenceDate)} at ${
          reminder.bookingTime
        } (India time). Sign in to your Car Wash account to choose an available slot. This is a reminder only; no booking or payment has been created.`,
      );

      await advanceMonthlyReminder(reminder, claimedAt, nextOccurrenceDate);
      monthlyPromptsSent += 1;
    } catch (error) {
      await RecurringBookingReminder.updateOne(
        { _id: reminder._id, reminderClaimedAt: claimedAt },
        { $set: { reminderClaimedAt: null } },
      );
      failures += 1;
      console.error(
        `Monthly rebooking reminder failed for ${String(reminder._id)}: ${
          error instanceof Error ? error.message : 'Unknown error'
        }`,
      );
    }
  }

  return { bookingRemindersSent, monthlyPromptsSent, failures };
};

export const BookingReminderService = {
  createMonthlyBookingReminder,
  getMonthlyBookingReminders,
  cancelMonthlyBookingReminder,
  runDueReminders,
};
