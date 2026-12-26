import { z } from "zod";

const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/);

export const createLeaveValidation = z.object({
  body: z.object({
    startDate: dateKey,
    endDate: dateKey,
    leaveType: z.enum(["Paid", "Unpaid"]),
    halfDay: z.boolean().optional(),
    reason: z.string().trim().min(1).max(1000),
    requestType: z.enum(["Leave", "TaskPause"]).optional(),
    bookingId: objectId.optional(),
  }),
});

export const reviewLeaveValidation = z.object({
  params: z.object({ id: objectId }),
  body: z.object({
    decision: z.enum(["Approved", "Rejected"]),
    leaveType: z.enum(["Paid", "Unpaid"]).optional(),
    reviewNote: z.string().trim().max(1000).optional(),
    reassignments: z.array(z.object({ bookingId: objectId, workerId: objectId })).optional(),
    reschedules: z.array(z.object({
      bookingId: objectId,
      bookingDate: dateKey,
      bookingTime: z.string().regex(/^\d{2}:\d{2}$/),
    })).optional(),
  }),
});

export const leaveIdValidation = z.object({
  params: z.object({ id: objectId }),
});

export const reassignPauseTaskValidation = z.object({
  params: z.object({ id: objectId }),
  body: z.object({ workerId: objectId }),
});

export const leaveListQueryValidation = z.object({
  query: z.object({
    status: z.enum(["Pending", "Reviewed"]).optional(),
    requestType: z.enum(["Leave", "TaskPause"]).optional(),
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    sortBy: z
      .enum([
        "workerName",
        "startDate",
        "endDate",
        "leaveType",
        "halfDay",
        "status",
        "reviewNote",
        "createdAt",
      ])
      .optional(),
    sortOrder: z.enum(["asc", "desc"]).optional(),
  }).strict(),
});

export const payrollListQueryValidation = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    sortBy: z
      .enum([
        "workerName",
        "periodStart",
        "periodEnd",
        "monthlySalary",
        "basePay",
        "absentDays",
        "paidLeaveDays",
        "unpaidLeaveDays",
        "overtimeHours",
        "overtimePay",
        "deductions",
        "additionalDeductionAmount",
        "incentiveAmount",
        "grossPay",
        "netPay",
        "status",
        "paidAt",
        "paymentReference",
        "incentiveNote",
        "deductionNote",
      ])
      .optional(),
    sortOrder: z.enum(["asc", "desc"]).optional(),
  }).strict(),
});

export const generatePayrollValidation = z.object({
  body: z.object({
    periodStart: dateKey,
    periodEnd: dateKey,
  }),
});

export const updatePayrollValidation = z.object({
  params: z.object({ id: objectId }),
  body: z.object({
    action: z.enum(["adjust", "approve", "pay"]),
    paymentReference: z.string().trim().max(120).optional(),
    incentiveAmount: z.number().finite().min(0).max(10_000_000).optional(),
    incentiveNote: z.string().trim().max(500).optional(),
    additionalDeductionAmount: z.number().finite().min(0).max(10_000_000).optional(),
    deductionNote: z.string().trim().max(500).optional(),
  }),
});
