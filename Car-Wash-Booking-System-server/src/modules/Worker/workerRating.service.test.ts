import assert from 'node:assert/strict';
import test from 'node:test';
import {Types} from 'mongoose';
import Booking from '../Booking/booking.model';
import {Worker} from './worker.model';
import {WorkerRatingService} from './workerRating.service';

const workerId = '64b64c0f1f3a5b1d6e7c8a93';
const customerId = '64b64c0f1f3a5b1d6e7c8a94';
const bookingId = '64b64c0f1f3a5b1d6e7c8a95';

test('returns average and recent ratings for the assigned worker', async t => {
  t.mock.method(Booking, 'exists', async () => ({_id: bookingId}) as never);
  t.mock.method(
    Worker,
    'findById',
    () => ({select: () => ({lean: async () => ({_id: workerId})})}) as never,
  );
  t.mock.method(
    Booking,
    'aggregate',
    async () => [{averageRating: 4.25, ratingCount: 4}] as never,
  );
  t.mock.method(
    Booking,
    'find',
    () => ({
      select: () => ({
        sort: () => ({
          limit: () => ({
            lean: async () => [
              {
                _id: bookingId,
                customerRating: 5,
                customerReview: 'Great wash',
                serviceNameSnapshot: 'Exterior wash',
                bookingDate: new Date('2026-12-01T00:00:00.000Z'),
                reviewedAt: new Date('2026-12-01T02:00:00.000Z'),
              },
            ],
          }),
        }),
      }),
    }) as never,
  );

  const result = await WorkerRatingService.getWorkerRatings({
    workerId,
    viewerId: customerId,
    viewerRole: 'CUSTOMER',
    bookingId,
  });

  assert.equal(result.averageRating, 4.3);
  assert.equal(result.ratingCount, 4);
  assert.equal(result.ratings[0]?.review, 'Great wash');
});

test('does not expose ratings to a customer whose booking is not assigned to the worker', async t => {
  t.mock.method(Booking, 'exists', async () => null as never);

  await assert.rejects(
    WorkerRatingService.getWorkerRatings({
      workerId,
      viewerId: customerId,
      viewerRole: 'CUSTOMER',
      bookingId,
    }),
    /not assigned to your booking/,
  );
});

test('workers cannot read another worker’s ratings', async () => {
  await assert.rejects(
    WorkerRatingService.getWorkerRatings({
      workerId,
      viewerId: customerId,
      viewerRole: 'WORKER',
    }),
    /only view their own ratings/,
  );
});

test('aggregates completed review scores for worker management lists', async t => {
  t.mock.method(
    Booking,
    'aggregate',
    async () => [
      {
        _id: workerId,
        averageRating: 4.5,
        ratingCount: 6,
      },
    ] as never,
  );

  const summaries = await WorkerRatingService.getWorkerRatingSummaries([
    new Types.ObjectId(workerId),
  ]);

  assert.deepEqual(summaries.get(workerId), {
    averageRating: 4.5,
    ratingCount: 6,
  });
});
