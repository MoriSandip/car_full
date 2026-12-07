import assert from 'node:assert/strict';
import test from 'node:test';
import Booking from './booking.model';
import { Customer } from '../Customer/customer.model';
import { NotificationService } from '../Notification/notification.service';
import { RecurringBookingReminder } from './recurringBookingReminder.model';
import { BookingReminderService } from './bookingReminder.service';

test('creates or re-enables a monthly reminder from a date-only string', async (t) => {
  const booking = {
    _id: '64b64c0f1f3a5b1d6e7c8a90',
    societyId: '64b64c0f1f3a5b1d6e7c8a91',
    bookingDate: new Date('2030-01-31T00:00:00.000Z'),
    bookingTime: '09:15',
    serviceNameSnapshot: 'Exterior wash',
  };
  let update: Record<string, unknown> | undefined;
  let options: Record<string, unknown> | undefined;

  t.mock.method(Booking, 'findOne', async () => booking as never);
  t.mock.method(
    RecurringBookingReminder,
    'findOneAndUpdate',
    async (
      _filter: unknown,
      reminderUpdate: unknown,
      reminderOptions: unknown,
    ) => {
      update = reminderUpdate as Record<string, unknown>;
      options = reminderOptions as Record<string, unknown>;
      return { _id: 'reminder-id' } as never;
    },
  );

  await BookingReminderService.createMonthlyBookingReminder(
    '64b64c0f1f3a5b1d6e7c8a92',
    '64b64c0f1f3a5b1d6e7c8a90',
    '2030-04-30',
  );

  assert.equal(options?.upsert, true);
  assert.equal(
    (update?.$set as Record<string, unknown>).endDate instanceof Date,
    true,
  );
  assert.equal(
    ((update?.$set as Record<string, unknown>).endDate as Date).toISOString(),
    '2030-04-30T00:00:00.000Z',
  );
  assert.equal((update?.$set as Record<string, unknown>).status, 'Active');
});

test('a failed booking reminder email releases its claim for the next run', async (t) => {
  const booking = {
    _id: 'booking-id',
    customerId: 'customer-id',
    bookingDate: new Date('2027-01-31T00:00:00.000Z'),
    bookingTime: '09:15',
    serviceNameSnapshot: 'Exterior wash',
  };
  const updates: Array<{ update: unknown }> = [];
  let deliveryAttempts = 0;

  t.mock.method(Booking, 'find', (() => ({
    select: () => ({
      limit: async () => [booking],
    }),
  })) as never);
  t.mock.method(Booking, 'findOneAndUpdate', async () => booking as never);
  t.mock.method(
    Booking,
    'updateOne',
    async (_filter: unknown, update: unknown) => {
      updates.push({ update });
      return { modifiedCount: 1 } as never;
    },
  );
  t.mock.method(
    Customer,
    'findById',
    () =>
      ({
        select: async () => ({ email: 'reminder-test@example.com' }),
      }) as never,
  );
  t.mock.method(
    NotificationService,
    'sendNotificationEmailOrThrow',
    async () => {
      deliveryAttempts += 1;
      if (deliveryAttempts === 1) throw new Error('Temporary SMTP failure');
    },
  );
  t.mock.method(
    RecurringBookingReminder,
    'find',
    () =>
      ({
        sort: () => ({
          limit: async () => [],
        }),
      }) as never,
  );

  const now = new Date('2027-01-30T03:45:00.000Z');
  const failedRun = await BookingReminderService.runDueReminders(now);
  const releasedClaim = updates[0]?.update as {
    $set?: Record<string, unknown>;
  };

  assert.equal(failedRun.failures, 1);
  assert.equal(releasedClaim.$set?.reminder24hClaimedAt, null);

  const successfulRun = await BookingReminderService.runDueReminders(now);
  assert.equal(deliveryAttempts, 2);
  assert.equal(successfulRun.bookingRemindersSent, 1);
  assert.equal(successfulRun.failures, 0);
});

test('a failed monthly reminder email is retried and advances after delivery', async (t) => {
  const reminder = {
    _id: 'monthly-reminder-id',
    customerId: 'customer-id',
    nextOccurrenceDate: new Date('2027-02-28T00:00:00.000Z'),
    bookingTime: '09:15',
    dayOfMonth: 31,
    endDate: new Date('2027-04-30T00:00:00.000Z'),
    serviceNameSnapshot: 'Exterior wash',
  };
  const updates: Array<{ update: unknown }> = [];
  let deliveryAttempts = 0;

  t.mock.method(
    Booking,
    'find',
    () =>
      ({
        select: () => ({
          limit: async () => [],
        }),
      }) as never,
  );
  t.mock.method(
    RecurringBookingReminder,
    'find',
    () =>
      ({
        sort: () => ({
          limit: async () => [reminder],
        }),
      }) as never,
  );
  t.mock.method(
    RecurringBookingReminder,
    'findOneAndUpdate',
    async () => reminder as never,
  );
  t.mock.method(
    RecurringBookingReminder,
    'updateOne',
    async (_filter: unknown, update: unknown) => {
      updates.push({ update });
      return { modifiedCount: 1 } as never;
    },
  );
  t.mock.method(
    Customer,
    'findById',
    () =>
      ({
        select: async () => ({
          name: 'Test customer',
          email: 'reminder-test@example.com',
        }),
      }) as never,
  );
  t.mock.method(
    NotificationService,
    'sendNotificationEmailOrThrow',
    async () => {
      deliveryAttempts += 1;
      if (deliveryAttempts === 1) throw new Error('Temporary SMTP failure');
    },
  );

  const now = new Date('2027-01-30T03:45:00.000Z');
  const failedRun = await BookingReminderService.runDueReminders(now);
  const releasedClaim = updates[0]?.update as {
    $set?: Record<string, unknown>;
  };

  assert.equal(failedRun.failures, 1);
  assert.equal(releasedClaim.$set?.reminderClaimedAt, null);

  const successfulRun = await BookingReminderService.runDueReminders(now);
  const advancedReminder = updates[1]?.update as {
    $set?: Record<string, unknown>;
  };

  assert.equal(deliveryAttempts, 2);
  assert.equal(successfulRun.monthlyPromptsSent, 1);
  assert.equal(successfulRun.failures, 0);
  assert.ok(advancedReminder.$set?.nextOccurrenceDate instanceof Date);
});
