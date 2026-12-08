import { z } from "zod";
import { isValidDateKey, minutesFromClock } from "./workerShift.utils";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid ID.");
const dateKey = z.string().refine(isValidDateKey, "Date must be a valid YYYY-MM-DD date.");
const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must use 24-hour HH:mm format.");
const shiftAssignment = {
  workerId: objectId,
  societyId: objectId,
  startTime: clockTime,
  endTime: clockTime,
};

const validateShiftTimes = (
  { startTime, endTime }: { startTime: string; endTime: string },
  ctx: z.RefinementCtx,
) => {
  const start = minutesFromClock(startTime);
  const end = minutesFromClock(endTime);
  if (start === null || end === null || start === end) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: "Shift start and end times must be different.",
      path: ["endTime"],
    });
  }
};

const shiftBody = z.object({
  ...shiftAssignment,
  shiftDate: dateKey,
}).superRefine(validateShiftTimes);

const shiftRangeBody = z
  .object({
    ...shiftAssignment,
    startDate: dateKey,
    endDate: dateKey,
  })
  .refine(({ startDate, endDate }) => endDate >= startDate, {
    message: "End date must be on or after start date.",
    path: ["endDate"],
  })
  .superRefine(validateShiftTimes);

export const listWorkerShiftsValidation = z.object({
  query: z
    .object({
      date: dateKey.optional(),
      month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/).optional(),
      page: z.coerce.number().int().min(1).optional(),
      limit: z.coerce.number().int().min(1).max(100).optional(),
      sortBy: z
        .enum(["shiftDate", "workerName", "societyName", "startTime", "endTime"])
        .optional(),
      sortOrder: z.enum(["asc", "desc"]).optional(),
    })
    .strict()
    .refine(({ date, month }) => Boolean(date) !== Boolean(month), {
      message: "Choose exactly one shift date or month.",
    }),
});

export const workerShiftValidation = z.object({
  body: shiftBody,
});

export const workerShiftRangeValidation = z.object({
  body: shiftRangeBody,
});

export const workerShiftIdValidation = z.object({
  params: z.object({ id: objectId }),
});

export const updateWorkerShiftValidation = z.object({
  params: z.object({ id: objectId }),
  body: shiftBody,
});
