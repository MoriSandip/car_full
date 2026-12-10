import httpStatus from 'http-status';
import mongoose, { Types } from 'mongoose';
import AppError from '../../app/errors/AppError';
import { Worker } from '../Worker/worker.model';
import { Attendance } from './attendance.model';
import { currentTenantContext } from '../../app/tenancy/tenantContext';
import { WorkerShift } from '../Worker/workerShift.model';
import { minutesFromClock } from '../Worker/workerShift.utils';
import { Society } from '../Society/society.model';
import {
  distanceBetweenCoordinatesMeters,
  isWithinAttendanceGeofence,
} from './attendance.utils';
import { ImageUploadService } from '../Upload/imageUpload.service';
import { Company } from '../Company/company.model';

const isLocationAttendanceEnabled = async () => {
  const companyId = currentTenantContext()?.companyId;
  if (!companyId) return true;
  const company = await Company.findById(companyId)
    .select('features.locationBasedAttendance')
    .lean();
  return company?.features?.locationBasedAttendance !== false;
};

const getAttendanceLocation = async (
  societyId: Types.ObjectId,
  latitude?: number,
  longitude?: number,
) => {
  if (!(await isLocationAttendanceEnabled())) {
    return {
      latitude: null,
      longitude: null,
      distance: null,
    };
  }
  if (latitude === undefined || longitude === undefined) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "Location coordinates are required for this company's attendance.",
    );
  }
  return {
    latitude,
    longitude,
    distance: await getGeofenceDistance(societyId, latitude, longitude),
  };
};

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

const previousDateKey = (dateKey: string) => {
  const date = new Date(`${dateKey}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
};

const getOpenOvernightAttendance = async (
  workerId: string,
  dateKey: string,
  selection: string,
) => {
  const shiftDate = previousDateKey(dateKey);
  const shift = await WorkerShift.findOne({ workerId, shiftDate })
    .select('startTime endTime')
    .lean();
  const shiftStart = shift ? minutesFromClock(shift.startTime) : null;
  const shiftEnd = shift ? minutesFromClock(shift.endTime) : null;
  if (
    shiftStart === null ||
    shiftEnd === null ||
    shiftEnd >= shiftStart
  ) {
    return null;
  }
  return Attendance.findOne({
    workerId,
    dateKey: shiftDate,
    punchOutAt: null,
  }).select(selection);
};

const getMyAttendance = async (workerId: string) => {
  const dateKey = getIndiaDateKey();
  const todayAttendance = await Attendance.findOne({ workerId, dateKey })
    .select('+punchInSelfie +punchOutSelfie')
    .lean();
  if (todayAttendance) return todayAttendance;
  const overnightAttendance = await getOpenOvernightAttendance(
    workerId,
    dateKey,
    '+punchInSelfie +punchOutSelfie',
  );
  return overnightAttendance ?? null;
};

const getMyAttendanceHistory = async (
  workerId: string,
  pageValue: unknown,
  limitValue: unknown,
  sortByValue: unknown,
  sortOrderValue: unknown,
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
      ? Math.min(100, Math.max(1, Number(limitValue)))
      : 10;
  const allowedSortFields = ["dateKey", "punchInAt", "punchOutAt", "status"];
  const requestedSortBy =
    typeof sortByValue === "string" && allowedSortFields.includes(sortByValue)
      ? sortByValue
      : "dateKey";
  const sortBy = requestedSortBy === "status" ? "punchOutAt" : requestedSortBy;
  const sortDirection: 1 | -1 = sortOrderValue === "asc" ? 1 : -1;

  const [records, total] = await Promise.all([
    Attendance.find({ workerId: new Types.ObjectId(workerId) })
      .select('+punchInSelfie +punchOutSelfie')
      .sort({ [sortBy]: sortDirection, _id: sortDirection })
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
  latitude: number | undefined,
  longitude: number | undefined,
  publicApiOrigin: string,
) => {
  const dateKey = getIndiaDateKey();
  const openOvernightAttendance = await getOpenOvernightAttendance(
    workerId,
    dateKey,
    'dateKey',
  );
  if (openOvernightAttendance) {
    throw new AppError(
      httpStatus.CONFLICT,
      'Punch out from your overnight shift before starting another attendance.',
    );
  }
  const shift = await WorkerShift.findOne({ workerId, shiftDate: dateKey });
  if (!shift) {
    throw new AppError(
      httpStatus.CONFLICT,
      'No shift is scheduled for you today. Contact an administrator.',
    );
  }
  const location = await getAttendanceLocation(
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
      punchInLatitude: location.latitude,
      punchInLongitude: location.longitude,
      punchInDistanceMeters: location.distance,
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
  latitude: number | undefined,
  longitude: number | undefined,
  publicApiOrigin: string,
) => {
  const dateKey = getIndiaDateKey();
  const todayAttendance = await Attendance.findOne({
    workerId,
    dateKey,
    punchOutAt: null,
  }).select('societyId dateKey');
  const currentAttendance =
    todayAttendance ??
    (await getOpenOvernightAttendance(
      workerId,
      dateKey,
      'societyId dateKey',
    ));
  if (!currentAttendance) {
    throw new AppError(
      httpStatus.CONFLICT,
      'Punch in first, or punch out has already been completed today.',
    );
  }
  const shift = currentAttendance.societyId
    ? null
    : await WorkerShift.findOne({
        workerId,
        shiftDate: currentAttendance.dateKey,
      });
  const societyId = currentAttendance.societyId ?? shift?.societyId;
  if (!societyId) {
    throw new AppError(
      httpStatus.CONFLICT,
      'Today’s attendance has no scheduled society. Contact an administrator.',
    );
  }
  const location = await getAttendanceLocation(societyId, latitude, longitude);
  const selfieUpload = await ImageUploadService.uploadDataUrl(
    selfie,
    publicApiOrigin,
  );
  const attendance = await Attendance.findOneAndUpdate(
    {
      workerId,
      dateKey: currentAttendance.dateKey,
      punchOutAt: null,
    },
    {
      $set: {
        punchOutAt: new Date(),
        punchOutSelfie: selfieUpload.url,
        punchOutLatitude: location.latitude,
        punchOutLongitude: location.longitude,
        punchOutDistanceMeters: location.distance,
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

const getDailyReport = async (
  dateValue: unknown,
  workerValue: unknown,
  pageValue?: unknown,
  limitValue?: unknown,
  sortByValue?: unknown,
  sortOrderValue?: unknown,
) => {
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
  const summaryRecords = records;
  const scheduled = records.filter((record) => record.shift).length;

  const summary = {
    totalWorkers: summaryRecords.length,
    scheduled,
    present: summaryRecords.filter((record) => record.status === 'PRESENT')
      .length,
    absent: summaryRecords.filter((record) => record.status === 'ABSENT')
      .length,
    notScheduled: summaryRecords.filter(
      (record) => record.status === 'NOT_SCHEDULED',
    ).length,
  };
  const hasPagination = limitValue !== undefined;
  const allowedSortFields = [
    'workerName',
    'workerPhone',
    'workerEmail',
    'shiftStartTime',
    'shiftEndTime',
    'societyName',
    'status',
    'punchInAt',
    'punchInDistanceMeters',
    'punchInLatitude',
    'punchInLongitude',
    'punchInSelfie',
    'punchOutAt',
    'punchOutDistanceMeters',
    'punchOutLatitude',
    'punchOutLongitude',
    'punchOutSelfie',
  ];

  if (!hasPagination) {
    return {
      date: dateKey,
      summary,
      records,
    };
  }

  const page =
    typeof pageValue === 'string' && /^\d+$/.test(pageValue)
      ? Math.max(1, Number(pageValue))
      : 1;
  const limit =
    typeof limitValue === 'string' && /^\d+$/.test(limitValue)
      ? Math.min(100, Math.max(1, Number(limitValue)))
      : 25;
  const sortBy =
    typeof sortByValue === 'string' && allowedSortFields.includes(sortByValue)
      ? sortByValue
      : 'workerName';
  const sortDirection = sortOrderValue === 'asc' ? 1 : -1;
  const getSortValue = (record: (typeof records)[number]) => {
    switch (sortBy) {
      case 'workerName':
        return record.worker.name;
      case 'workerPhone':
        return record.worker.phone;
      case 'workerEmail':
        return record.worker.email;
      case 'shiftStartTime':
        return record.shift?.startTime;
      case 'shiftEndTime':
        return record.shift?.endTime;
      case 'societyName': {
        const societyId = record.shift?.societyId as unknown;
        return societyId && typeof societyId === 'object' && 'name' in societyId
          ? String(societyId.name)
          : '';
      }
      case 'status':
        return record.status;
      default:
        return record.attendance?.[
          sortBy as keyof NonNullable<typeof record.attendance>
        ];
    }
  };
  const sortedRecords = [...records].sort((left, right) => {
    const leftValue = getSortValue(left);
    const rightValue = getSortValue(right);
    if (leftValue == null || rightValue == null) {
      if (leftValue == null && rightValue == null) return 0;
      return leftValue == null ? 1 : -1;
    }
    const comparison =
      leftValue instanceof Date && rightValue instanceof Date
        ? leftValue.getTime() - rightValue.getTime()
        : typeof leftValue === 'number' && typeof rightValue === 'number'
          ? leftValue - rightValue
          : String(leftValue).localeCompare(String(rightValue), undefined, {
            numeric: true,
            sensitivity: 'base',
          });
    return comparison * sortDirection;
  });
  const startIndex = (page - 1) * limit;

  return {
    date: dateKey,
    summary,
    records: sortedRecords.slice(startIndex, startIndex + limit),
    meta: {
      page,
      limit,
      total: records.length,
      totalPages: Math.ceil(records.length / limit),
    },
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
