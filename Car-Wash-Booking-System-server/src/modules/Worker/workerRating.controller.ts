import {Request, Response} from 'express';
import httpStatus from 'http-status';
import AppError from '../../app/errors/AppError';
import catchAsync from '../../app/utils/catchAsync';
import sendResponse from '../../app/utils/sendResponse';
import {WorkerRatingService} from './workerRating.service';

const getWorkerRatings = catchAsync(async (req: Request, res: Response) => {
  const viewerRole = req.user?.role;
  if (!viewerRole || viewerRole === 'USER') {
    throw new AppError(403, 'You cannot view worker ratings.');
  }
  const result = await WorkerRatingService.getWorkerRatings({
    workerId: req.params.id,
    viewerId: String(req.user?.sub),
    viewerRole,
    bookingId: req.query.bookingId ? String(req.query.bookingId) : undefined,
  });
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Worker ratings retrieved successfully.',
    data: result,
  });
});

const getMyRatings = catchAsync(async (req: Request, res: Response) => {
  const result = await WorkerRatingService.getWorkerRatings({
    workerId: String(req.user?.sub),
    viewerId: String(req.user?.sub),
    viewerRole: 'WORKER',
  });
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Your ratings retrieved successfully.',
    data: result,
  });
});

export const WorkerRatingController = {getWorkerRatings, getMyRatings};
