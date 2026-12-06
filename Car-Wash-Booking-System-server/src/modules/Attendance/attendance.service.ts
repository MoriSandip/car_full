import httpStatus from 'http-status';
import mongoose, { Types } from 'mongoose';
import AppError from '../../app/errors/AppError';
import { Worker } from '../Worker/worker.model';
import { Attendance } from './attendance.model';
import { currentTenantContext } from '../../app/tenancy/tenantContext';
import { WorkerShift } from '../Worker/workerShift.model';
import { Society } from '../Society/society.model';
import {
  distanceBetweenCoordinatesMeters,
  isWithinAttendanceGeofence,
} from './attendance.utils';
import { ImageUploadService } from '../Upload/imageUpload.service';

const getGeofenceDistance = async (
  societyId: Types.ObjectId,
  latitude: number,
  longitude: number,
) => {
  const society = await Society.findOne({
    _id: societyId,
    status: 'VERIFIED',
    isDeleted: { $ne: true },
  }).select('latitude longitude');
  if (
    !society ||
    !Number.isFinite(society.latitude) ||
    !Number.isFinite(society.longitude)
  ) {
    throw new AppError(
      httpStatus.CONFLICT,
      'The scheduled society has no valid GPS coordinates. Contact an administrator.',
    );
  }
  const distance = distanceBetweenCoordinatesMeters(
    latitude,
    longitude,
    society.latitude!,
    society.longitude!,
  );
  if (!isWithinAttendanceGeofence(distance)) {
    throw new AppError(
      httpStatus.FORBIDDEN,
      `Attendance can only be recorded within 150 metres of the scheduled society. Current distance: ${Math.round(distance)} metres.`,
    );
  }
  return distance;
};

const getIndiaDateKey = (date = new Date()) => {
  const dateParts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const part = (type: 'year' | 'month' | 'day') =>
    dateParts.find((value) => value.type === type)?.value;
  const year = part('year');
  const month = part('month');
  const day = part('day');

  if (!year || !month || !day) {
    throw new Error('Could not determine attendance date in Asia/Kolkata.');
  }

  return `${year}-${month}-${day}`;
};

const getMyAttendance = async (workerId: string) =>
  Attendance.findOne({ workerId, dateKey: getIndiaDateKey() })
    .select('+punchInSelfie +punchOutSelfie')
    .lean();

const getMyAttendanceHistory = async (
  workerId: string,
  pageValue: unknown,
  limitValue: unknown,
) => {
  if (!Types.ObjectId.isValid(workerId)) {
    throw new AppError(httpStatus.UNAUTHORIZED, 'Authenticated worker is invalid.');
  }

  const page =
    typeof pageValue === 'string' && /^\d+$/.test(pageValue)
      ? Math.max(1, Number(pageValue))
      : 1;
  const limit =
    typeof limitValue === 'string' && /^\d+$/.test(limitValue)
      ? Math.min(31, Math.max(1, Number(limitValue)))
      : 10;

  const [records, total] = await Promise.all([
    Attendance.find({ workerId: new Types.ObjectId(workerId) })
      .select('+punchInSelfie +punchOutSelfie')
      .sort({ dateKey: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Attendance.countDocuments({ workerId: new Types.ObjectId(workerId) }),
  ]);

  return {
    records,
    meta: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  };
};

const punchIn = async (
  workerId: string,
  selfie: string,
  latitude: number,
  longitude: number,
  publicApiOrigin: string,
) => {
  const dateKey = getIndiaDateKey();
  const shift = await WorkerShift.findOne({ workerId, shiftDate: dateKey });
  if (!shift) {
    throw new AppError(
      httpStatus.CONFLICT,
      'No shift is scheduled for you today. Contact an administrator.',
    );
  }
  const distance = await getGeofenceDistance(
    shift.societyId,
    latitude,
    longitude,
  );
  const selfieUpload = await ImageUploadService.uploadDataUrl(
    selfie,
    publicApiOrigin,
  );
  try {
    return await Attendance.create({
      workerId,
      societyId: shift.societyId,
      dateKey,
      punchInAt: new Date(),
      punchInSelfie: selfieUpload.url,
      punchInLatitude: latitude,
      punchInLongitude: longitude,
      punchInDistanceMeters: distance,
    });
  } catch (error) {
    if (
      error instanceof mongoose.mongo.MongoServerError &&
      error.code === 11000
    ) {
      throw new AppError(
        httpStatus.CONFLICT,
        'You have already punched in today.',
      );
    }
    throw error;
  }
};

const punchOut = async (
  workerId: string,
  selfie: string,
  latitude: number,
  longitude: number,
  publicApiOrigin: string,
) => {
  const dateKey = getIndiaDateKey();
  const currentAttendance = await Attendance.findOne({
    workerId,
    dateKey,
    punchOutAt: null,
  }).select('societyId');
  if (!currentAttendance) {
    throw new AppError(
      httpStatus.CONFLICT,
      'Punch in first, or punch out has already been completed today.',
    );
  }
  const shift = currentAttendance.societyId
    ? null
    : await WorkerShift.findOne({ workerId, shiftDate: dateKey });
  const societyId = currentAttendance.societyId ?? shift?.societyId;
  if (!societyId) {
    throw new AppError(
      httpStatus.CONFLICT,
      'Today’s attendance has no scheduled society. Contact an administrator.',
    );
  }
  const distance = await getGeofenceDistance(societyId, latitude, longitude);
  const selfieUpload = await ImageUploadService.uploadDataUrl(
    selfie,
    publicApiOrigin,
  );
  const attendance = await Attendance.findOneAndUpdate(
    {
      workerId,
      dateKey,
      punchOutAt: null,
    },
    {
      $set: {
        punchOutAt: new Date(),
        punchOutSelfie: selfieUpload.url,
        punchOutLatitude: latitude,
        punchOutLongitude: longitude,
        punchOutDistanceMeters: distance,
      },
    },
    { new: true, runValidators: true },
  )
    .select('+punchInSelfie +punchOutSelfie')
    .lean();

  if (!attendance) {
    throw new AppError(
      httpStatus.CONFLICT,
      'Punch in first, or punch out has already been completed today.',
    );
  }

  return attendance;
};

const getDailyReport = async (dateValue: unknown, workerValue: unknown) => {
  const dateKey =
    typeof dateValue === 'string' && dateValue
      ? dateValue
      : getIndiaDateKey();

  const parsedDate = new Date(`${dateKey}T00:00:00.000Z`);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(dateKey) ||
    Number.isNaN(parsedDate.getTime()) ||
    parsedDate.toISOString().slice(0, 10) !== dateKey
  ) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Date must be YYYY-MM-DD.');
  }

  const workerId =
    typeof workerValue === 'string' && workerValue ? workerValue : undefined;
  if (workerId && !Types.ObjectId.isValid(workerId)) {
    throw new AppError(httpStatus.BAD_REQUEST, 'Invalid worker ID.');
  }

  const workerFilter: Record<string, unknown> = { status: 'ACTIVE' };
  const societyIds = currentTenantContext()?.societyIds;
  if (societyIds) workerFilter.societyIds = { $in: societyIds };
  if (workerId) workerFilter._id = new Types.ObjectId(workerId);

  const workers = await Worker.find(workerFilter)
    .select('name email phone')
    .sort({ name: 1 })
    .lean();
  const [shifts, attendances] = await Promise.all([
    WorkerShift.find({
      shiftDate: dateKey,
      workerId: { $in: workers.map((worker) => worker._id) },
    })
      .populate('societyId', 'name')
      .lean(),
    Attendance.find({
      dateKey,
      workerId: {
        $in: workers.map((worker) => worker._id),
        ...(workerId ? { $eq: new Types.ObjectId(workerId) } : {}),
      },
    })
      .select('+punchInSelfie +punchOutSelfie')
      .lean(),
  ]);
  const shiftByWorker = new Map(
    shifts.map((shift) => [String(shift.workerId), shift]),
  );
  const byWorker = new Map(
    attendances.map((attendance) => [
      String(attendance.workerId),
      attendance,
    ]),
  );
  const records = workers.map((worker) => {
    const attendance = byWorker.get(String(worker._id));
    const shift = shiftByWorker.get(String(worker._id));
    return {
      worker,
      shift: shift ?? null,
      attendance: attendance ?? null,
      status: attendance ? 'PRESENT' : shift ? 'ABSENT' : 'NOT_SCHEDULED',
    };
  });
  const scheduled = records.filter((record) => record.shift).length;

  return {
    date: dateKey,
    summary: {
      totalWorkers: records.length,
      scheduled,
      present: records.filter((record) => record.status === 'PRESENT').length,
      absent: records.filter((record) => record.status === 'ABSENT').length,
      notScheduled: records.filter((record) => record.status === 'NOT_SCHEDULED')
        .length,
    },
    records,
  };
};

export const AttendanceServices = {
  getIndiaDateKey,
  getMyAttendance,
  getMyAttendanceHistory,
  punchIn,
  punchOut,
  getDailyReport,
};
