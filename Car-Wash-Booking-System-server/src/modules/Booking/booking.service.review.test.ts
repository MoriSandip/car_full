import assert from 'node:assert/strict';
import test from 'node:test';
import Booking from './booking.model';
import {BookingService} from './booking.service';

const bookingId = '64b64c0f1f3a5b1d6e7c8a93';
const customerId = '64b64c0f1f3a5b1d6e7c8a94';

test('only completed bookings assigned to a worker can be reviewed', async t => {
  let reviewFilter: Record<string, unknown> | undefined;
  t.mock.method(
    Booking,
    'findOneAndUpdate',
    async (filter: Record<string, unknown>) => {
      reviewFilter = filter;
      return null as never;
    },
  );
  t.mock.method(
    Booking,
    'findOne',
    () => ({
      select: async () => ({status: 'Completed', workerId: null}),
    }) as never,
  );

  await assert.rejects(
    BookingService.submitBookingReview(bookingId, customerId, 5),
    /no assigned worker to review/,
  );
  assert.deepEqual(reviewFilter?.workerId, {$ne: null});
});
