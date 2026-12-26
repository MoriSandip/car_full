import mongoose, { Types } from "mongoose";
import AppError from "../../app/errors/AppError";
import Booking from "../Booking/booking.model";
import { BookingService } from "../Booking/booking.service";
import { Attendance } from "../Attendance/attendance.model";
import { Worker } from "./worker.model";
import { User } from "../Auth/auth.model";
import { LeaveRequest } from "./leaveRequest.model";
import { Payroll } from "./payroll.model";
import { NotificationService } from "../Notification/notification.service";
import { currentTenantContext } from "../../app/tenancy/tenantContext";
import {
  buildPayrollListFilter,
  calculatePayrollAdjustmentTotals,
  calculatePayrollAmounts,
  buildTaskPauseBookingFilter,
  roundPayrollMoney,
} from "./leavePayroll.utils";

type TReassignment = { bookingId: string; workerId: string };
type TLeaveListOptions = {
  status?: "Pending" | "Reviewed";
  requestType?: "Leave" | "TaskPause";
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
};
type TPayrollListOptions = Omit<TLeaveListOptions, "status">;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
const parseDate = (value: string) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!datePattern.test(value) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new AppError(400, "Dates must be valid YYYY-MM-DD values.");
  }
  return date;
};
const addDays = (date: Date, count: number) => {
  const next = new Date(date);
  next.setUTCDate(next.getUTCDate() + count);
  return next;
};
const getAssignedWorkerIds = async () => {
  const societyIds = currentTenantContext()?.societyIds;
  return Worker.distinct(
    "_id",
    societyIds ? { societyIds: { $in: societyIds } } : {},
  );
};
const compareListValues = (
  left: unknown,
  right: unknown,
  direction: "asc" | "desc",
) => {
  if (left == null || right == null) {
    if (left == null && right == null) return 0;
    return left == null ? 1 : -1;
  }
  const comparison =
    left instanceof Date && right instanceof Date
      ? left.getTime() - right.getTime()
      : typeof left === "number" && typeof right === "number"
        ? left - right
        : typeof left === "boolean" && typeof right === "boolean"
          ? Number(left) - Number(right)
          : String(left).localeCompare(String(right), undefined, {
              numeric: true,
              sensitivity: "base",
            });
  return comparison * (direction === "asc" ? 1 : -1);
};
const populatedName = (value: unknown) =>
  typeof value === "object" && value !== null && "name" in value
    ? String(value.name)
    : "";

const dispatchLeaveEvent = async (
  leave: InstanceType<typeof LeaveRequest>,
  action: "leave.requested" | "leave.reviewed" | "leave.cancelled",
  actorId: string,
  actorRole: "ADMIN" | "WORKER",
) => {
  const recipients: Array<{ id: string; role: "ADMIN" | "WORKER" }> = [];
  if (actorRole === "ADMIN") {
    recipients.push({ id: String(leave.workerId), role: "WORKER" });
  } else {
    const worker = await Worker.findById(leave.workerId).select("societyIds");
    const scopes: Record<string, unknown>[] = [];
    if (worker?.societyIds?.length) {
      scopes.push({ societyIds: { $in: worker.societyIds } });
    }
    const companyId = currentTenantContext()?.companyId;
    if (companyId) scopes.push({ companyId });
    if (scopes.length) {
      const admins = await User.find({
        role: "admin",
        isDeleted: { $ne: true },
        $or: scopes,
      }).select("_id");
      recipients.push(
        ...admins.map((admin) => ({ id: String(admin._id), role: "ADMIN" as const })),
      );
    }
  }

  const leaveCopy = {
    "leave.requested": ["Worker leave request", "A worker submitted a leave request."],
    "leave.reviewed": ["Leave request reviewed", `Your leave request was ${leave.status.toLowerCase()}.`],
    "leave.cancelled": ["Leave request cancelled", "A worker cancelled a pending leave request."],
  } as const;
  const taskPauseCopy = {
    "leave.requested": ["Worker task pause request", "A worker requested temporary coverage for an assigned customer task."],
    "leave.reviewed": ["Task pause request reviewed", `Your task pause request was ${leave.status.toLowerCase()}.`],
    "leave.cancelled": ["Task pause request cancelled", "A worker cancelled a pending task pause request."],
  } as const;
  const copy = (leave.requestType === "TaskPause" ? taskPauseCopy : leaveCopy)[action];
  await NotificationService.notifyUsers(
    {
      eventKey: `${leave._id}:${action}:${leave.updatedAt?.getTime() || Date.now()}`,
      type: action,
      title: copy[0],
      body: copy[1],
      actorId,
      actorRole,
      referenceId: String(leave._id),
      referenceType: "leave",
      action,
      deepLink: `deverp://leave/${leave._id}`,
      createdAt: leave.updatedAt || new Date(),
    },
    recipients,
  );
};

const notifyLeaveEvent = async (
  ...parameters: Parameters<typeof dispatchLeaveEvent>
) => {
  try {
    await dispatchLeaveEvent(...parameters);
  } catch (error) {
    console.error("Leave workflow notification could not be recorded.", {
      error: error instanceof Error ? error.message : "Unknown notification error",
    });
  }
};

const createLeaveRequest = async (
  workerId: string,
  payload: {
    startDate: string;
    endDate: string;
    leaveType: "Paid" | "Unpaid";
    halfDay?: boolean;
    reason: string;
    requestType?: "Leave" | "TaskPause";
    bookingId?: string;
  },
) => {
  const start = parseDate(payload.startDate);
  const end = parseDate(payload.endDate);
  const days = (end.getTime() - start.getTime()) / 86_400_000;
  if (days < 0 || days > 30) throw new AppError(400, "Leave must be a maximum of 31 consecutive days.");
  const todayKey = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  if (payload.startDate < todayKey) {
    throw new AppError(400, "Leave requests must start today or in the future.");
  }
  if (payload.halfDay && payload.startDate !== payload.endDate) {
    throw new AppError(400, "Half-day leave can only be requested for one day.");
  }
  if (payload.requestType === "TaskPause") {
    if (!payload.bookingId || !Types.ObjectId.isValid(payload.bookingId)) {
      throw new AppError(400, "A task pause request requires a valid booking ID.");
    }
    const booking = await Booking.findOne({
      _id: payload.bookingId,
      workerId: new Types.ObjectId(workerId),
      isDeleted: false,
    }).select("_id bookingDate");
    if (!booking) {
      throw new AppError(404, "Assigned task not found.");
    }
    payload.startDate = booking.bookingDate.toISOString().slice(0, 10);
    payload.endDate = payload.startDate;
  }
  const overlap = await LeaveRequest.exists({
    workerId,
    ...(payload.requestType === "TaskPause"
      ? {
          requestType: "TaskPause",
          bookingId: payload.bookingId,
        }
      : { requestType: { $ne: "TaskPause" } }),
    status: { $in: ["Pending", "Approved"] },
    ...(payload.requestType === "TaskPause"
      ? {}
      : {
          startDate: { $lte: payload.endDate },
          endDate: { $gte: payload.startDate },
        }),
  });
  if (overlap) {
    throw new AppError(
      409,
      payload.requestType === "TaskPause"
        ? "A pending or approved pause request already exists for this task."
        : "A pending or approved leave already overlaps these dates.",
    );
  }
  const leave = await LeaveRequest.create({
    ...payload,
    workerId,
    status: "Pending",
  });
  await notifyLeaveEvent(leave, "leave.requested", workerId, "WORKER");
  return leave;
};

const listLeaves = async (
  workerId?: string,
  options?: TLeaveListOptions,
) => {
  const workerIds = workerId ? [new Types.ObjectId(workerId)] : await getAssignedWorkerIds();
  const statusFilter =
    options?.status === "Pending"
      ? "Pending"
      : options?.status === "Reviewed"
        ? { $in: ["Approved", "Rejected", "Cancelled"] }
        : undefined;
  const leaves = await LeaveRequest.find({
    workerId: { $in: workerIds },
    ...(options?.requestType ? { requestType: options.requestType } : {}),
  })
    .where(statusFilter ? { status: statusFilter } : {})
    .populate("workerId", "name email phone")
    .populate("reviewedBy", "name")
    .populate(
      "bookingId",
      "bookingDate bookingTime serviceNameSnapshot societyId flatId carId workerId",
    )
    .populate("bookingId.workerId", "name")
    .sort({ createdAt: -1 })
    .lean();
  if (workerId) return leaves;

  const needsPagination = options?.limit !== undefined;
  const sortBy = options?.sortBy ?? "createdAt";
  const direction = options?.sortOrder === "asc" ? "asc" : "desc";
  const getLeaveSortValue = (leave: (typeof leaves)[number]): unknown => {
    if (sortBy === "workerName") {
      return populatedName(leave.workerId);
    }
    return leave[sortBy as keyof typeof leave];
  };
  const sortedLeaves = needsPagination
    ? [...leaves].sort((left, right) =>
        compareListValues(
          getLeaveSortValue(left),
          getLeaveSortValue(right),
          direction,
        ),
      )
    : leaves;
  const page = Math.max(1, Math.floor(options?.page ?? 1));
  const limit = Math.min(100, Math.max(1, Math.floor(options?.limit ?? 25)));
  const records = needsPagination
    ? sortedLeaves.slice((page - 1) * limit, page * limit)
    : sortedLeaves;
  const enriched = await Promise.all(
    records.map(async (leave) => {
      const start = parseDate(leave.startDate);
      const endExclusive = addDays(parseDate(leave.endDate), 1);
      const assignedWorkerId =
        leave.workerId &&
        typeof leave.workerId === "object" &&
        "_id" in leave.workerId
          ? String(leave.workerId._id)
          : String(leave.workerId);
      const populatedBookingId =
        leave.bookingId &&
        typeof leave.bookingId === "object" &&
        "_id" in leave.bookingId
          ? String(leave.bookingId._id)
          : leave.bookingId
            ? String(leave.bookingId)
            : null;
      const bookingFilter =
        leave.requestType === "TaskPause"
          ? buildTaskPauseBookingFilter(populatedBookingId)
          : {
              workerId: assignedWorkerId,
              bookingDate: { $gte: start, $lt: endExclusive },
              status: { $in: ["Pending", "Confirmed", "InProgress"] },
              isDeleted: false,
            };
      const bookings = await Booking.find(bookingFilter)
        .select("_id bookingDate bookingTime status serviceNameSnapshot societyId flatId carId")
        .populate("societyId", "name")
        .populate("flatId", "flatNumber block")
        .populate("carId", "registrationNumber make model")
        .lean();
      return { ...leave, affectedBookings: bookings };
    }),
  );
  if (!needsPagination) return enriched;
  return {
    data: enriched,
    meta: {
      page,
      limit,
      total: leaves.length,
      totalPages: Math.ceil(leaves.length / limit),
    },
  };
};

const getPauseTaskWorkerRoster = async (leaveId: string) => {
  if (!Types.ObjectId.isValid(leaveId)) {
    throw new AppError(400, "Invalid pause request ID.");
  }
  const leave = await LeaveRequest.findOne({
    _id: leaveId,
    requestType: "TaskPause",
    status: { $in: ["Pending", "Approved"] },
  }).select("bookingId workerId");
  if (!leave?.bookingId) {
    throw new AppError(404, "Task pause request not found.");
  }
  return BookingService.getReplacementWorkerRoster(
    String(leave.bookingId),
    String(leave.workerId),
  );
};

const reassignApprovedPauseTask = async (
  leaveId: string,
  adminId: string,
  workerId: string,
) => {
  if (
    !Types.ObjectId.isValid(leaveId) ||
    !Types.ObjectId.isValid(adminId) ||
    !Types.ObjectId.isValid(workerId)
  ) {
    throw new AppError(400, "Invalid pause request, administrator, or worker ID.");
  }
  const leave = await LeaveRequest.findOne({
    _id: leaveId,
    requestType: "TaskPause",
    status: "Approved",
  });
  if (!leave?.bookingId) {
    throw new AppError(404, "Approved task pause request not found.");
  }
  const sourceWorker = await Worker.findOne({
    _id: leave.workerId,
    ...(currentTenantContext()?.societyIds
      ? { societyIds: { $in: currentTenantContext()?.societyIds } }
      : {}),
  }).select("_id");
  if (!sourceWorker) {
    throw new AppError(404, "Approved task pause request not found.");
  }
  const assignment = await BookingService.assignTaskPauseReplacement(
    String(leave.bookingId),
    String(leave.workerId),
    workerId,
    adminId,
  );
  await NotificationService.notifyBookingAssigned(assignment.bookingId, {
    id: adminId,
    role: "ADMIN",
  });
  return assignment;
};

const reviewLeave = async (
  leaveId: string,
  adminId: string,
  payload: {
    decision: "Approved" | "Rejected";
    leaveType?: "Paid" | "Unpaid";
    reviewNote?: string;
    reassignments?: TReassignment[];
    reschedules?: Array<{bookingId: string; bookingDate: string; bookingTime: string}>;
  },
) => {
  if (!Types.ObjectId.isValid(leaveId) || !Types.ObjectId.isValid(adminId)) {
    throw new AppError(400, "Invalid leave or administrator ID.");
  }
  const leave = await LeaveRequest.findById(leaveId);
  if (!leave) throw new AppError(404, "Leave request not found.");
  const assignedWorker = await Worker.findOne({
    _id: leave.workerId,
    ...(currentTenantContext()?.societyIds
      ? { societyIds: { $in: currentTenantContext()?.societyIds } }
      : {}),
  }).select("_id");
  if (!assignedWorker) throw new AppError(404, "Leave request not found.");
  if (leave.status !== "Pending") throw new AppError(409, "Only pending leave requests can be reviewed.");

  const reassignedBookingIds: string[] = [];
  if (payload.decision === "Approved") {
    const start = parseDate(leave.startDate);
    const endExclusive = addDays(parseDate(leave.endDate), 1);
    const bookings = await Booking.find(
      leave.requestType === "TaskPause"
        ? buildTaskPauseBookingFilter(leave.bookingId)
        : {
            workerId: leave.workerId,
            bookingDate: { $gte: start, $lt: endExclusive },
            status: { $in: ["Pending", "Confirmed", "InProgress"] },
            isDeleted: false,
          },
    ).select("_id bookingDate workerId societyId");
    if (leave.requestType === "TaskPause" && (payload.reschedules ?? []).length) {
      const rescheduleIds = payload.reschedules!.map((item) => item.bookingId);
      if (new Set(rescheduleIds).size !== rescheduleIds.length) {
        throw new AppError(400, "A task can only be rescheduled once.");
      }
      for (const reschedule of payload.reschedules!) {
        if (!bookings.some((booking) => String(booking._id) === reschedule.bookingId)) {
          throw new AppError(400, "Reschedule includes a task outside this pause request.");
        }
        await BookingService.updateBooking(
          reschedule.bookingId,
          {
            bookingDate: reschedule.bookingDate,
            bookingTime: reschedule.bookingTime,
            remarks: "Rescheduled by administrator after worker task pause request.",
          },
          undefined,
          adminId,
        );
      }
    }
    const assignments = payload.reassignments ?? [];
    const assignmentMap = new Map(assignments.map((item) => [item.bookingId, item.workerId]));
    if (new Set(assignments.map((item) => item.bookingId)).size !== assignments.length) {
      throw new AppError(400, "A booking can only have one replacement assignment.");
    }
    if (
      !(payload.reschedules ?? []).length &&
      bookings.some((booking) => !assignmentMap.has(String(booking._id)))
    ) {
      throw new AppError(400, "Reassign every active booking on the leave dates before approval.");
    }
    if (assignments.some((item) => !bookings.some((booking) => String(booking._id) === item.bookingId))) {
      throw new AppError(400, "Reassignment includes a booking outside this leave request.");
    }
    const replacementIds = [...new Set(assignments.map((item) => item.workerId))];
    if (replacementIds.some((id) => !Types.ObjectId.isValid(id) || id === String(leave.workerId))) {
      throw new AppError(400, "Select a valid replacement worker.");
    }
    const replacements = await Worker.find({
      _id: { $in: replacementIds },
      status: "ACTIVE",
      verificationStatus: { $ne: "Pending" },
    }).select("_id societyIds");
    if (replacements.length !== replacementIds.length) throw new AppError(400, "Replacement worker must be active.");
    for (const assignment of assignments) {
      const booking = bookings.find((item) => String(item._id) === assignment.bookingId)!;
      const replacement = replacements.find(
        (worker) => String(worker._id) === assignment.workerId,
      );
      if (
        !replacement?.societyIds?.some(
          (societyId) => String(societyId) === String(booking.societyId),
        )
      ) {
        throw new AppError(
          400,
          "Replacement worker must be assigned to the booking society.",
        );
      }
      const dateKey = booking.bookingDate.toISOString().slice(0, 10);
      const conflictingLeave = await LeaveRequest.exists({
        workerId: assignment.workerId,
        requestType: { $ne: "TaskPause" },
        status: "Approved",
        startDate: { $lte: dateKey },
        endDate: { $gte: dateKey },
      });
      if (conflictingLeave) throw new AppError(409, "A replacement worker is on approved leave for an assigned booking date.");
    }
    if (assignments.length) {
      if (leave.requestType === "TaskPause") {
        for (const assignment of assignments) {
          await BookingService.assignTaskPauseReplacement(
            assignment.bookingId,
            String(leave.workerId),
            assignment.workerId,
            adminId,
          );
        }
      } else {
        const results = await Promise.all(
          assignments.map(({ bookingId, workerId }) =>
            Booking.updateOne(
              {
                _id: new Types.ObjectId(bookingId),
                workerId: leave.workerId,
                status: { $in: ["Pending", "Confirmed", "InProgress"] },
              },
              {
                $set: {
                  workerId: new Types.ObjectId(workerId),
                  assignedAt: new Date(),
                  assignedBy: new Types.ObjectId(adminId),
                },
              },
            ),
          ),
        );
        if (results.some((result) => result.matchedCount !== 1)) {
          throw new AppError(409, "One or more bookings changed while leave approval was being processed. Review and retry.");
        }
      }
      reassignedBookingIds.push(...assignments.map(({ bookingId }) => bookingId));
    }
  }

  leave.status = payload.decision;
  if (payload.decision === "Approved") {
    if (leave.requestType !== "TaskPause") {
      leave.leaveType = payload.leaveType ?? leave.leaveType;
    }
  }
  leave.reviewedBy = new Types.ObjectId(adminId);
  leave.reviewedAt = new Date();
  leave.reviewNote = payload.reviewNote;
  await leave.save();
  await notifyLeaveEvent(leave, "leave.reviewed", adminId, "ADMIN");
  await Promise.all(
    reassignedBookingIds.map((bookingId) =>
      NotificationService.notifyBookingAssigned(bookingId, {
        id: adminId,
        role: "ADMIN",
      }),
    ),
  );
  return leave;
};

const cancelLeave = async (workerId: string, leaveId: string) => {
  const leave = await LeaveRequest.findOne({ _id: leaveId, workerId, status: "Pending" });
  if (!leave) throw new AppError(404, "Pending leave request not found.");
  leave.status = "Cancelled";
  await leave.save();
  await notifyLeaveEvent(leave, "leave.cancelled", workerId, "WORKER");
  return leave;
};

const calculatePayroll = async (
  worker: { _id: Types.ObjectId; monthlySalary?: number; createdAt?: Date },
  periodStart: string,
  periodEnd: string,
) => {
  const start = parseDate(periodStart);
  const end = parseDate(periodEnd);
  const dayCount = (end.getTime() - start.getTime()) / 86_400_000;
  if (dayCount < 0 || dayCount > 61) throw new AppError(400, "Payroll period must be between 1 and 62 days.");
  const employmentStart = worker.createdAt
    ? worker.createdAt.toISOString().slice(0, 10)
    : periodStart;
  const [attendance, leaves] = await Promise.all([
    Attendance.find({ workerId: worker._id, dateKey: { $gte: periodStart, $lte: periodEnd } }).lean(),
    LeaveRequest.find({
      workerId: worker._id,
      requestType: { $ne: "TaskPause" },
      status: "Approved",
      startDate: { $lte: periodEnd },
      endDate: { $gte: periodStart },
    }).lean(),
  ]);
  const attendanceByDay = new Map(attendance.map((item) => [item.dateKey, item]));
  const leaveByDay = new Map<string, { type: "Paid" | "Unpaid"; fraction: number }>();
  for (const leave of leaves) {
    const first = parseDate(leave.startDate) < start ? start : parseDate(leave.startDate);
    const lastCandidate = parseDate(leave.endDate);
    const last = lastCandidate > end ? end : lastCandidate;
    for (let date = first; date <= last; date = addDays(date, 1)) {
      const key = date.toISOString().slice(0, 10);
      leaveByDay.set(key, {
        type: leave.leaveType,
        fraction: leave.halfDay ? 0.5 : 1,
      });
    }
  }

  const monthlySalary = Number(worker.monthlySalary || 0);
  return {
    periodStart,
    periodEnd,
    monthlySalary,
    ...calculatePayrollAmounts({
      monthlySalary,
      periodStart,
      periodEnd,
      employmentStart,
      attendanceByDay,
      leaveByDay,
    }),
    incentiveAmount: 0,
    incentiveNote: "",
    additionalDeductionAmount: 0,
    deductionNote: "",
    currency: "INR",
  };
};

const generatePayroll = async (adminId: string, periodStart: string, periodEnd: string) => {
  parseDate(periodStart);
  const parsedStart = parseDate(periodStart);
  const parsedEnd = parseDate(periodEnd);
  const dayCount = (parsedEnd.getTime() - parsedStart.getTime()) / 86_400_000;
  if (dayCount < 0 || dayCount > 61) {
    throw new AppError(400, "Payroll period must be between 1 and 62 days.");
  }
  if (!Types.ObjectId.isValid(adminId)) throw new AppError(400, "Invalid administrator ID.");
  const todayKey = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  if (periodEnd >= todayKey) {
    throw new AppError(400, "Payroll can only be generated for a completed period ending before today.");
  }
  const societyIds = currentTenantContext()?.societyIds;
  const workers = await Worker.find({
    status: "ACTIVE",
    ...(societyIds ? { societyIds: { $in: societyIds } } : {}),
  }).select("_id monthlySalary createdAt");
  if (!workers.length) return [];
  const missingSalary = workers.filter((worker) => Number(worker.monthlySalary || 0) <= 0);
  if (missingSalary.length) {
    throw new AppError(400, "Set a positive monthly salary for every active worker before generating payroll.");
  }
  const existing = await Payroll.findOne({
    workerId: { $in: workers.map((worker) => worker._id) },
    periodStart: { $lte: periodEnd },
    periodEnd: { $gte: periodStart },
  }).select("_id");
  if (existing) throw new AppError(409, "A payroll run already overlaps this date range.");
  const records = await Promise.all(workers.map(async (worker) => ({
    workerId: worker._id,
    ...(await calculatePayroll(worker, periodStart, periodEnd)),
    generatedBy: new Types.ObjectId(adminId),
    status: "Draft" as const,
  })));
  try {
    return await Payroll.insertMany(records, { ordered: true });
  } catch (error) {
    if (error instanceof mongoose.mongo.MongoServerError && error.code === 11000) {
      throw new AppError(409, "Payroll already exists for this period.");
    }
    throw error;
  }
};

const listPayroll = async (
  workerId?: string,
  options?: TPayrollListOptions,
) => {
  const workerIds = workerId
    ? [new Types.ObjectId(workerId)]
    : await getAssignedWorkerIds();
  const payroll = await Payroll.find(
    buildPayrollListFilter(workerIds, Boolean(workerId)),
  )
    .populate("workerId", "name email phone monthlySalary")
    .sort({ periodStart: -1, createdAt: -1 })
    .lean();
  if (workerId || options?.limit === undefined) return payroll;

  const page = Math.max(1, Math.floor(options.page ?? 1));
  const limit = Math.min(100, Math.max(1, Math.floor(options.limit)));
  const sortBy = options.sortBy ?? "periodStart";
  const direction = options.sortOrder === "asc" ? "asc" : "desc";
  const sorted = [...payroll].sort((left, right) => {
    const leftValue =
      sortBy === "workerName"
        ? populatedName(left.workerId)
        : left[sortBy as keyof typeof left];
    const rightValue =
      sortBy === "workerName"
        ? populatedName(right.workerId)
        : right[sortBy as keyof typeof right];
    return compareListValues(leftValue, rightValue, direction);
  });
  return {
    data: sorted.slice((page - 1) * limit, page * limit),
    meta: {
      page,
      limit,
      total: payroll.length,
      totalPages: Math.ceil(payroll.length / limit),
    },
  };
};

const updatePayroll = async (
  id: string,
  adminId: string,
  payload: {
    action: "adjust" | "approve" | "pay";
    paymentReference?: string;
    incentiveAmount?: number;
    incentiveNote?: string;
    additionalDeductionAmount?: number;
    deductionNote?: string;
  },
) => {
  if (!Types.ObjectId.isValid(id) || !Types.ObjectId.isValid(adminId)) {
    throw new AppError(400, "Invalid payroll or administrator ID.");
  }
  const payroll = await Payroll.findById(id);
  if (!payroll) throw new AppError(404, "Payroll record not found.");
  const worker = await Worker.findOne({
    _id: payroll.workerId,
    ...(currentTenantContext()?.societyIds
      ? { societyIds: { $in: currentTenantContext()?.societyIds } }
      : {}),
  }).select("_id");
  if (!worker) throw new AppError(404, "Payroll record not found.");
  if (payload.action === "adjust") {
    if (payroll.status !== "Draft") {
      throw new AppError(409, "Only draft payroll can be adjusted.");
    }
    if (
      payload.incentiveAmount === undefined &&
      payload.incentiveNote === undefined &&
      payload.additionalDeductionAmount === undefined &&
      payload.deductionNote === undefined
    ) {
      throw new AppError(400, "Provide at least one payroll adjustment.");
    }
    if (payload.incentiveAmount !== undefined) {
      payroll.incentiveAmount = roundPayrollMoney(payload.incentiveAmount);
    }
    if (payload.incentiveNote !== undefined) {
      payroll.incentiveNote = payload.incentiveNote;
    }
    if (payload.additionalDeductionAmount !== undefined) {
      payroll.additionalDeductionAmount = roundPayrollMoney(
        payload.additionalDeductionAmount,
      );
    }
    if (payload.deductionNote !== undefined) {
      payroll.deductionNote = payload.deductionNote;
    }
    const totals = calculatePayrollAdjustmentTotals({
      basePay: payroll.basePay,
      overtimePay: payroll.overtimePay,
      deductions: payroll.deductions,
      incentiveAmount: payroll.incentiveAmount,
      additionalDeductionAmount: payroll.additionalDeductionAmount,
    });
    payroll.grossPay = totals.grossPay;
    payroll.netPay = totals.netPay;
  } else if (payload.action === "approve") {
    if (payroll.status !== "Draft") throw new AppError(409, "Only draft payroll can be approved.");
    payroll.status = "Approved";
    payroll.approvedBy = new Types.ObjectId(adminId);
  } else {
    if (payroll.status !== "Approved") throw new AppError(409, "Approve payroll before recording payment.");
    payroll.status = "Paid";
    payroll.paidBy = new Types.ObjectId(adminId);
    payroll.paidAt = new Date();
    payroll.paymentReference = payload.paymentReference;
  }
  await payroll.save();
  return payroll;
};

export const LeavePayrollServices = {
  createLeaveRequest,
  listLeaves,
  getPauseTaskWorkerRoster,
  reassignApprovedPauseTask,
  reviewLeave,
  cancelLeave,
  generatePayroll,
  listPayroll,
  updatePayroll,
};
