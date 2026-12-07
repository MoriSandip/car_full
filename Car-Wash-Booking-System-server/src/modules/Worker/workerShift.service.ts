import httpStatus from "http-status";
import { Types } from "mongoose";
import AppError from "../../app/errors/AppError";
import { Society } from "../Society/society.model";
import { Attendance } from "../Attendance/attendance.model";
import { Worker } from "./worker.model";
import { WorkerShift } from "./workerShift.model";
import { isValidDateKey, minutesFromClock } from "./workerShift.utils";
import { LeaveRequest } from "./leaveRequest.model";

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
  if (start === null || end === null || end <= start) {
    throw new AppError(httpStatus.BAD_REQUEST, "Shift times must be valid and end after start.");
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

const listShifts = async (date: string) => {
  if (!isValidDateKey(date)) {
    throw new AppError(httpStatus.BAD_REQUEST, "Date must be a valid YYYY-MM-DD date.");
  }
  return WorkerShift.find({ shiftDate: date })
    .populate("workerId", "name email phone status")
    .populate("societyId", "name address city")
    .sort({ startTime: 1, _id: 1 })
    .lean();
};

const getMyShift = async (workerId: string, date: string) => {
  if (!Types.ObjectId.isValid(workerId) || !isValidDateKey(date)) {
    throw new AppError(httpStatus.BAD_REQUEST, "Worker ID or shift date is invalid.");
  }
  return WorkerShift.findOne({ workerId, shiftDate: date })
    .populate("societyId", "name address city")
    .lean();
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
  updateShift,
  deleteShift,
};
