import {Types} from 'mongoose';
import AppError from '../../app/errors/AppError';
import Booking from '../Booking/booking.model';
import {Worker} from './worker.model';

export type WorkerRatingViewerRole =
  | 'CUSTOMER'
  | 'WORKER'
  | 'ADMIN'
  | 'SUPER_ADMIN';

const ratingFilter = (workerId: Types.ObjectId) => ({
  workerId,
  status: 'Completed',
  isDeleted: false,
  customerRating: {$gte: 1, $lte: 5},
});

const getWorkerRatings = async ({
  workerId,
  viewerId,
  viewerRole,
  bookingId,
}: {
  workerId: string;
  viewerId: string;
  viewerRole: WorkerRatingViewerRole;
  bookingId?: string;
}) => {
  if (!Types.ObjectId.isValid(workerId)) {
    throw new AppError(400, 'Invalid worker ID.');
  }
  const workerObjectId = new Types.ObjectId(workerId);

  if (viewerRole === 'WORKER' && viewerId !== workerId) {
    throw new AppError(403, 'Workers can only view their own ratings.');
  }
  if (viewerRole === 'CUSTOMER') {
    if (!bookingId || !Types.ObjectId.isValid(bookingId)) {
      throw new AppError(403, 'Ratings are available only for an assigned booking.');
    }
    const assignedBooking = await Booking.exists({
      _id: new Types.ObjectId(bookingId),
      workerId: workerObjectId,
      customerId: new Types.ObjectId(viewerId),
      isDeleted: false,
      status: {$ne: 'Cancelled'},
    });
    if (!assignedBooking) {
      throw new AppError(403, 'This worker is not assigned to your booking.');
    }
  }

  const worker = await Worker.findById(workerObjectId).select('_id').lean();
  if (!worker) throw new AppError(404, 'Worker not found.');

  const filter = ratingFilter(workerObjectId);
  const [summary, ratings] = await Promise.all([
    Booking.aggregate([
      {$match: filter},
      {
        $group: {
          _id: '$workerId',
          ratingCount: {$sum: 1},
          averageRating: {$avg: '$customerRating'},
        },
      },
    ]),
    Booking.find(filter)
      .select('customerRating customerReview reviewedAt serviceNameSnapshot bookingDate')
      .sort({reviewedAt: -1, _id: -1})
      .limit(20)
      .lean(),
  ]);
  const average = summary[0]?.averageRating ?? 0;

  return {
    workerId,
    averageRating: Math.round(average * 10) / 10,
    ratingCount: summary[0]?.ratingCount ?? 0,
    ratings: ratings.map(rating => ({
      _id: String(rating._id),
      rating: rating.customerRating,
      review: rating.customerReview || '',
      serviceName: rating.serviceNameSnapshot,
      serviceDate: rating.bookingDate,
      createdAt: rating.reviewedAt,
    })),
  };
};

const getWorkerRatingSummaries = async (workerIds: Types.ObjectId[]) => {
  if (!workerIds.length) return new Map<string, {averageRating: number; ratingCount: number}>();
  const summaries = await Booking.aggregate([
    {
      $match: {
        workerId: {$in: workerIds},
        status: 'Completed',
        isDeleted: false,
        customerRating: {$gte: 1, $lte: 5},
      },
    },
    {
      $group: {
        _id: '$workerId',
        ratingCount: {$sum: 1},
        averageRating: {$avg: '$customerRating'},
      },
    },
  ]);
  return new Map(
    summaries.map(summary => [
      String(summary._id),
      {
        averageRating: Math.round(summary.averageRating * 10) / 10,
        ratingCount: summary.ratingCount,
      },
    ]),
  );
};

export const WorkerRatingService = {
  getWorkerRatings,
  getWorkerRatingSummaries,
};
