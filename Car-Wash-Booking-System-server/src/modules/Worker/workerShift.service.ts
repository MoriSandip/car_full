import httpStatus from "http-status";
import { Types } from "mongoose";
import AppError from "../../app/errors/AppError";
import { Society } from "../Society/society.model";
import { Attendance } from "../Attendance/attendance.model";
import { Worker } from "./worker.model";
import { WorkerShift } from "./workerShift.model";
import {
  getMonthDateRange,
  isValidDateKey,
  minutesFromClock,
} from "./workerShift.utils";
import { LeaveRequest } from "./leaveRequest.model";
import { ATTENDANCE_GEOFENCE_RADIUS_METERS } from "../Attendance/attendance.utils";

type TShiftInput = {
  workerId: string;
  societyId: string;
  shiftDate: string;
  startTime: string;
  endTime: string;
};

const ensureShiftTarget = async (input: TShiftInput) => {
  if (!isValidDateKey(input.shiftDate)) {
    throw new AppError(httpStatus.BAD_REQUEST, "Shift date is invalid.");
  }
  const start = minutesFromClock(input.startTime);
  const end = minutesFromClock(input.endTime);
  if (start === null || end === null || end === start) {
    throw new AppError(
      httpStatus.BAD_REQUEST,
      "Shift times must be valid and start and end times must be different.",
    );
  }
  const [worker, society] = await Promise.all([
    Worker.findOne({
      _id: input.workerId,
      status: "ACTIVE",
      verificationStatus: { $ne: "Pending" },
      societyIds: input.societyId,
    }).select("_id societyIds"),
    Society.findOne({
      _id: input.societyId,
      status: "VERIFIED",
      isDeleted: { $ne: true },
    }).select("_id latitude longitude"),
  ]);
  if (!worker) {
    throw new AppError(httpStatus.NOT_FOUND, "Active worker is not assigned to this society.");
  }
  if (!society) {
    throw new AppError(httpStatus.NOT_FOUND, "Verified society not found.");
  }
  if (
    !Number.isFinite(society.latitude) ||
    !Number.isFinite(society.longitude)
  ) {
    throw new AppError(
      httpStatus.CONFLICT,
      "Add GPS coordinates to the society before scheduling attendance shifts.",
    );
  }
  const approvedLeave = await LeaveRequest.exists({
    workerId: worker._id,
    requestType: { $ne: "TaskPause" },
    status: "Approved",
    startDate: { $lte: input.shiftDate },
    endDate: { $gte: input.shiftDate },
  });
  if (approvedLeave) {
    throw new AppError(
      httpStatus.CONFLICT,
      "The worker has approved leave on this date.",
    );
  }
  return { worker, society };
};

const duplicateShiftError = (error: unknown) => {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  ) {
    throw new AppError(
      httpStatus.CONFLICT,
      "This worker already has a shift scheduled for the selected date.",
    );
  }
};

const listShifts = async ({
  date,
  month,
  page: pageValue,
  limit: limitValue,
  sortBy: sortByValue,
  sortOrder: sortOrderValue,
}: {
  date?: string;
  month?: string;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}) => {
  if (date && !isValidDateKey(date)) {
    throw new AppError(httpStatus.BAD_REQUEST, "Date must be a valid YYYY-MM-DD date.");
  }
  const monthRange = month ? getMonthDateRange(month) : null;
  if (month && !monthRange) {
    throw new AppError(httpStatus.BAD_REQUEST, "Month must use YYYY-MM format.");
  }
  if (!date && !monthRange) {
    throw new AppError(httpStatus.BAD_REQUEST, "Choose a shift date or month.");
  }

  let shiftDateFilter: string | { $gte: string; $lte: string };
  if (date) {
    shiftDateFilter = date;
  } else if (monthRange) {
    shiftDateFilter = {
      $gte: monthRange.startDate,
      $lte: monthRange.endDate,
    };
  } else {
    throw new AppError(httpStatus.BAD_REQUEST, "Choose a shift date or month.");
  }
  const shifts = await WorkerShift.find({ shiftDate: shiftDateFilter })
    .populate("workerId", "name email phone status")
    .populate("societyId", "name address city")
    .sort({ shiftDate: 1, startTime: 1, _id: 1 })
    .lean();
  if (limitValue === undefined) return shifts;

  const page = Math.max(1, Math.floor(pageValue ?? 1));
  const limit = Math.min(100, Math.max(1, Math.floor(limitValue)));
  const sortBy =
    sortByValue ??
    "shiftDate";
  const direction = sortOrderValue === "desc" ? -1 : 1;
  const getValue = (shift: (typeof shifts)[number]): unknown => {
    if (sortBy === "workerName" || sortBy === "societyName") {
      const reference =
        sortBy === "workerName" ? shift.workerId : shift.societyId;
      return typeof reference === "object" && reference && "name" in reference
        ? String(reference.name)
        : "";
    }
    return shift[sortBy as keyof typeof shift];
  };
  const sorted = [...shifts].sort((left, right) => {
    const leftValue = getValue(left);
    const rightValue = getValue(right);
    const comparison =
      typeof leftValue === "number" && typeof rightValue === "number"
        ? leftValue - rightValue
        : String(leftValue ?? "").localeCompare(String(rightValue ?? ""), undefined, {
            numeric: true,
            sensitivity: "base",
          });
    if (comparison) return comparison * direction;
    return (
      left.shiftDate.localeCompare(right.shiftDate) ||
      left.startTime.localeCompare(right.startTime) ||
      String(left._id).localeCompare(String(right._id))
    );
  });
  return {
    data: sorted.slice((page - 1) * limit, page * limit),
    meta: {
      page,
      limit,
      total: shifts.length,
      totalPages: Math.ceil(shifts.length / limit),
    },
  };
};

const getMyShift = async (workerId: string, date: string) => {
  if (!Types.ObjectId.isValid(workerId) || !isValidDateKey(date)) {
    throw new AppError(httpStatus.BAD_REQUEST, "Worker ID or shift date is invalid.");
  }
  const shift = await WorkerShift.findOne({ workerId, shiftDate: date })
    .populate("societyId", "name address city latitude longitude")
    .lean();
  return shift
    ? { ...shift, attendanceRadiusMeters: ATTENDANCE_GEOFENCE_RADIUS_METERS }
    : null;
};

const createShift = async (payload: TShiftInput, adminId: string) => {
  if (!Types.ObjectId.isValid(adminId)) {
    throw new AppError(
      httpStatus.INTERNAL_SERVER_ERROR,
      "Administrator context is invalid.",
    );
  }
  const { worker, society } = await ensureShiftTarget(payload);
  try {
    return await WorkerShift.create({
      ...payload,
      workerId: worker._id,
      societyId: society._id,
      assignedBy: new Types.ObjectId(adminId),
    });
  } catch (error) {
    duplicateShiftError(error);
    throw error;
  }
};

const createShiftsInRange = async (
  payload: Omit<TShiftInput, "shiftDate"> & {
    startDate: string;
    endDate: string;
  },
  adminId: string,
) => {
  const created: Awaited<ReturnType<typeof createShift>>[] = [];
  const failures: { date: string; message: string }[] = [];
  const date = new Date(`${payload.startDate}T00:00:00.000Z`);
  const endDate = new Date(`${payload.endDate}T00:00:00.000Z`);

  while (date <= endDate) {
    const shiftDate = date.toISOString().slice(0, 10);
    try {
      created.push(
        await createShift(
          {
            workerId: payload.workerId,
            societyId: payload.societyId,
            shiftDate,
            startTime: payload.startTime,
            endTime: payload.endTime,
          },
          adminId,
        ),
      );
    } catch (error) {
      failures.push({
        date: shiftDate,
        message:
          error instanceof Error
            ? error.message
            : "The request could not be completed.",
      });
    }
    date.setUTCDate(date.getUTCDate() + 1);
  }

  return { created, failures };
};

const updateShift = async (
  shiftId: string,
  payload: TShiftInput,
  adminId: string,
) => {
  if (!Types.ObjectId.isValid(shiftId) || !Types.ObjectId.isValid(adminId)) {
    throw new AppError(httpStatus.BAD_REQUEST, "Shift or administrator ID is invalid.");
  }
  const shift = await WorkerShift.findById(shiftId);
  if (!shift) throw new AppError(httpStatus.NOT_FOUND, "Worker shift not found.");
  const attendanceExists = await Attendance.exists({
    workerId: shift.workerId,
    dateKey: shift.shiftDate,
  });
  if (attendanceExists) {
    throw new AppError(
      httpStatus.CONFLICT,
      "A shift cannot be changed after attendance has been recorded.",
    );
  }
  const { worker, society } = await ensureShiftTarget(payload);
  Object.assign(shift, {
    ...payload,
    workerId: worker._id,
    societyId: society._id,
    assignedBy: new Types.ObjectId(adminId),
  });
  try {
    return await shift.save();
  } catch (error) {
    duplicateShiftError(error);
    throw error;
  }
};

const deleteShift = async (shiftId: string) => {
  if (!Types.ObjectId.isValid(shiftId)) {
    throw new AppError(httpStatus.BAD_REQUEST, "Shift ID is invalid.");
  }
  const shift = await WorkerShift.findById(shiftId);
  if (!shift) throw new AppError(httpStatus.NOT_FOUND, "Worker shift not found.");
  const attendanceExists = await Attendance.exists({
    workerId: shift.workerId,
    dateKey: shift.shiftDate,
  });
  if (attendanceExists) {
    throw new AppError(
      httpStatus.CONFLICT,
      "A shift cannot be deleted after attendance has been recorded.",
    );
  }
  await shift.deleteOne();
  return shift;
};

export const WorkerShiftService = {
  listShifts,
  getMyShift,
  createShift,
  createShiftsInRange,
  updateShift,
  deleteShift,
};
