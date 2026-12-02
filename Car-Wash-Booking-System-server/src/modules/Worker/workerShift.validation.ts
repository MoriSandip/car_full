import { z } from "zod";
import { isValidDateKey, minutesFromClock } from "./workerShift.utils";

const objectId = z.string().regex(/^[a-f\d]{24}$/i, "Invalid ID.");
const dateKey = z.string().refine(isValidDateKey, "Date must be a valid YYYY-MM-DD date.");
const clockTime = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Time must use 24-hour HH:mm format.");

const shiftBody = z
  .object({
    workerId: objectId,
    societyId: objectId,
    shiftDate: dateKey,
    startTime: clockTime,
    endTime: clockTime,
  })
  .refine(
    ({ startTime, endTime }) =>
      (minutesFromClock(startTime) ?? 1440) <
      (minutesFromClock(endTime) ?? -1),
    {
      message: "Shift end time must be after its start time; overnight shifts are not supported.",
      path: ["endTime"],
    },
  );

export const listWorkerShiftsValidation = z.object({
  query: z.object({ date: dateKey }),
});

export const workerShiftValidation = z.object({
  body: shiftBody,
});

export const workerShiftIdValidation = z.object({
  params: z.object({ id: objectId }),
});

export const updateWorkerShiftValidation = z.object({
  params: z.object({ id: objectId }),
  body: shiftBody,
});
