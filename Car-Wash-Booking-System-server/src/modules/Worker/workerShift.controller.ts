import httpStatus from "http-status";
import catchAsync from "../../app/utils/catchAsync";
import sendResponse from "../../app/utils/sendResponse";
import { WorkerShiftService } from "./workerShift.service";
import { AttendanceServices } from "../Attendance/attendance.service";

const listShifts = catchAsync(async (req, res) => {
  const data = await WorkerShiftService.listShifts({
    date: typeof req.query.date === "string" ? req.query.date : undefined,
    month: typeof req.query.month === "string" ? req.query.month : undefined,
    page: req.query.page ? Number(req.query.page) : undefined,
    limit: req.query.limit ? Number(req.query.limit) : undefined,
    sortBy: req.query.sortBy ? String(req.query.sortBy) : undefined,
    sortOrder: req.query.sortOrder === "desc" ? "desc" : "asc",
  });
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Worker shifts retrieved successfully.",
    data,
  });
});

const getMyShift = catchAsync(async (req, res) => {
  const data = await WorkerShiftService.getMyShift(
    String(req.user.sub),
    req.query.date
      ? String(req.query.date)
      : AttendanceServices.getIndiaDateKey(),
  );
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Your shift retrieved successfully.",
    data,
  });
});

const createShift = catchAsync(async (req, res) => {
  const data = await WorkerShiftService.createShift(
    req.body,
    String(req.user.userId ?? req.user.sub ?? ''),
  );
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.CREATED,
    message: "Worker shift created successfully.",
    data,
  });
});

const createShiftsInRange = catchAsync(async (req, res) => {
  const data = await WorkerShiftService.createShiftsInRange(
    req.body,
    String(req.user.userId ?? req.user.sub ?? ""),
  );
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Worker shift range processed.",
    data,
  });
});

const updateShift = catchAsync(async (req, res) => {
  const data = await WorkerShiftService.updateShift(
    req.params.id,
    req.body,
    String(req.user.userId ?? req.user.sub ?? ''),
  );
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Worker shift updated successfully.",
    data,
  });
});

const deleteShift = catchAsync(async (req, res) => {
  const data = await WorkerShiftService.deleteShift(req.params.id);
  sendResponse(res, {
    success: true,
    statusCode: httpStatus.OK,
    message: "Worker shift deleted successfully.",
    data,
  });
});

export const WorkerShiftController = {
  listShifts,
  getMyShift,
  createShift,
  createShiftsInRange,
  updateShift,
  deleteShift,
};
