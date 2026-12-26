
import { Request, Response } from 'express';
import httpStatus from 'http-status';

import catchAsync from '../../app/utils/catchAsync';
import sendResponse from '../../app/utils/sendResponse';
import { WorkerServices } from './worker.service';
import { BookingService } from '../Booking/booking.service';
import jwt from 'jsonwebtoken';
import config from '../../app/config';
import { getPublicApiOrigin } from '../../app/utils/imageStorage';

const createWorker = catchAsync(async (req, res) => {
  const worker = await WorkerServices.createWorkerIntoDB(req.body);

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.CREATED,
    message: 'Worker Registered Successfully',
    data: worker,
  });
});

const getAllWorkers = catchAsync(async (req, res) => {
  const result = await WorkerServices.getAllWorkersFromDB(req.query);

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: 'Workers Retrieved Successfully',
    meta: result.meta,
    data: result.data,
  });
});

const getWorkerStats = catchAsync(async (_req, res) => {
  const result = await WorkerServices.getWorkerStatsFromDB();

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: 'Worker statistics retrieved successfully',
    data: result,
  });
});

const getSingleWorker = catchAsync(async (req, res) => {
  const worker = await WorkerServices.getSingleWorkerFromDB(req.params.id);

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: 'Worker Retrieved Successfully',
    data: worker,
  });
});

const updateWorker = catchAsync(async (req, res) => {
  const worker = await WorkerServices.updateWorkerInDB(
    req.params.id,
    req.body,
  );

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: 'Worker Updated Successfully',
    data: worker,
  });
});

const verifyWorkerIdentity = catchAsync(async (req, res) => {
  const worker = await WorkerServices.verifyWorkerIdentity(
    req.params.id,
    String(req.user?.sub ?? req.user?.userId ?? ''),
  );
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: 'Worker identity and uniform verified',
    data: worker,
  });
});

const deleteWorker = catchAsync(async (req, res) => {
  const worker = await WorkerServices.deleteWorkerFromDB(req.params.id);

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: 'Worker account deactivated and future assignments handled',
    data: worker,
  });
});

const workerLogin = catchAsync(async (req, res) => {
  req.activityActor = {
    email: String(req.body.email ?? ''),
    role: 'WORKER',
  };
  const worker = await WorkerServices.workerLoginFromDB(
    String(req.body.email ?? ''),
    String(req.body.password ?? ''),
  );
  req.activityActor = {
    id: String(worker._id),
    name: worker.name,
    email: worker.email,
    role: 'WORKER',
    companyId: String(worker.companyId ?? ''),
  };
  const accessToken = jwt.sign(
    {
      sub: String(worker._id),
      role: 'WORKER',
      email: worker.email,
      sessionVersion: Number(worker.sessionVersion ?? 0),
    },
    config.jwt_access_secret as string,
    { expiresIn: '1d' },
  );
  const { password: _password, ...workerData } = worker.toObject();
  void _password;

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: 'Login successful.',
    data: { accessToken, worker: workerData, role: 'WORKER' },
  });
});

const getMyProfile = catchAsync(async (req, res) => {
  const workerId = (req as any).worker?._id;

  if (!workerId) {
    throw new Error('Authenticated worker not found');
  }

  const worker = await WorkerServices.getSingleWorkerFromDB(
    String(workerId),
  );

  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: 'Worker Profile Retrieved Successfully',
    data: worker,
  });
});

const updateMyProfile = catchAsync(async (req, res) => {
  const workerRequest = req as Request & {
    worker?: { _id?: string | { toString(): string } };
  };
  const workerId = String(workerRequest.worker?._id ?? '');
  if (!workerId) {
    return sendResponse(res, {
      success: false,
      statusCode: httpStatus.UNAUTHORIZED,
      message: 'Authenticated worker not found',
      data: null,
    });
  }

  const worker = await WorkerServices.updateMyProfile(workerId, req.body);
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: 'Worker profile updated successfully',
    data: worker,
  });
});

const getWorkerDashboard = catchAsync(
  async (req: Request, res: Response) => {
    // auth middleware sets req.worker for a verified WORKER token.
    const workerId =
      (req as any).worker?._id ??
      (req as any).user?.sub;

    if (!workerId) {
      throw new Error('Authenticated worker ID not found');
    }

    const result = await WorkerServices.getWorkerDashboard(
      String(workerId),
    );

    sendResponse(res, {
      statusCode: httpStatus.OK,
      success: true,
      message: 'Worker dashboard retrieved successfully',
      data: result,
    });
  },
);


const getAssignedBookings = catchAsync(async (req, res) => {
  const workerId =
    (req as any).worker?._id ??
    (req as any).user?.sub;

  if (!workerId) {
    return sendResponse(res, {
      statusCode: httpStatus.UNAUTHORIZED,
      success: false,
      message: 'Authenticated worker ID not found',
      data: null,
    });
  }

  const result = await WorkerServices.getAssignedBookingsFromDB(
    String(workerId),
    req.query as Record<string, unknown>,
  );

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Assigned bookings retrieved successfully',
    meta: result.meta,
    data: result.data,
  });
});

const respondToAssignedBooking = catchAsync(async (req, res) => {
  const workerId = (req as any).worker?._id ?? (req as any).user?.sub;
  const result = await BookingService.respondToWorkerAssignment(
    req.params.id,
    String(workerId ?? ''),
    req.body.response,
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message:
      req.body.response === 'accept'
        ? 'Assignment accepted successfully'
        : 'Assignment declined and backup search started',
    data: result,
  });
});

const getMyCashTransactions = catchAsync(async (req, res) => {
  const workerId = (req as any).worker?._id ?? (req as any).user?.sub;
  if (!workerId) {
    return sendResponse(res, {
      statusCode: httpStatus.UNAUTHORIZED,
      success: false,
      message: 'Authenticated worker ID not found',
      data: null,
    });
  }
  const result = await WorkerServices.getMyCashTransactionsFromDB(
    String(workerId),
    {
      page: Number(req.query.page) || 1,
      limit: Number(req.query.limit) || 20,
      status: req.query.status
        ? String(req.query.status) as 'Pending' | 'Paid' | 'Failed' | 'Refunded'
        : undefined,
      from: req.query.from ? String(req.query.from) : undefined,
      to: req.query.to ? String(req.query.to) : undefined,
      sortBy: req.query.sortBy ? String(req.query.sortBy) : undefined,
      sortOrder: req.query.sortOrder
        ? String(req.query.sortOrder) as 'asc' | 'desc'
        : undefined,
    },
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Your cash transactions were retrieved successfully',
    data: result.data,
    meta: {...result.meta, summary: result.summary},
  });
});


const updateAssignedBookingWork = catchAsync(async (req, res) => {
  const workerId = (req as any).worker?._id;

  const action = req.body.action;
  const cashReceived = req.body.cashReceived;

  const result = await WorkerServices.updateAssignedBookingWork(
    String(workerId || ""),
    req.params.id,
    action,
    cashReceived,
    req.body.completionOtp,
    req.body.latitude,
    req.body.longitude,
  );

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: `Work action '${action}' completed successfully`,
    data: result,
  });
});

const verifyAssignedVehicleQr = catchAsync(async (req, res) => {
  const workerId = (req as any).worker?._id ?? (req as any).user?.sub;
  const result = await WorkerServices.verifyAssignedVehicleQr(
    String(workerId || ''),
    req.params.id,
    req.body.qrToken,
  );

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Assigned vehicle verified successfully',
    data: result,
  });
});

const reportCustomerNoShow = catchAsync(async (req, res) => {
  const workerId = (req as any).worker?._id ?? (req as any).user?.sub;
  const result = await WorkerServices.reportCustomerNoShow(
    String(workerId || ''),
    req.params.id,
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Customer no-show report submitted for administrator review',
    data: result,
  });
});

const updateAssignedBookingEta = catchAsync(async (req, res) => {
  const workerId = (req as any).worker?._id ?? (req as any).user?.sub;
  const result = await WorkerServices.updateAssignedBookingEta(
    String(workerId || ''),
    req.params.id,
    req.body.etaMinutes,
  );
  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Arrival estimate shared with the customer',
    data: result,
  });
});

const updateAssignedBookingProgress = catchAsync(async (req, res) => {
  const workerId = (req as any).worker?._id;
  const result = await WorkerServices.updateAssignedBookingProgress(
    String(workerId || ''),
    req.params.id,
    req.body,
    getPublicApiOrigin(req),
  );

  sendResponse(res, {
    statusCode: httpStatus.OK,
    success: true,
    message: 'Cleaning progress updated successfully',
    data: result,
  });
});

export const WorkerControllers = {
  createWorker,
  getAllWorkers,
  getWorkerStats,
  getSingleWorker,
  updateWorker,
  verifyWorkerIdentity,
  deleteWorker,
  workerLogin,
  getMyProfile,
  updateMyProfile,
  getWorkerDashboard,
  getAssignedBookings,
  respondToAssignedBooking,
  getMyCashTransactions,
  verifyAssignedVehicleQr,
  reportCustomerNoShow,
  updateAssignedBookingEta,
  updateAssignedBookingWork,
  updateAssignedBookingProgress,
};
