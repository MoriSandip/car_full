import assert from "node:assert/strict";
import test from "node:test";
import {
  bookingTimesOverlap,
  estimateTravelBufferMinutes,
  getMonthDateRange,
  isValidDateKey,
  isWorkerAvailableForBooking,
  minutesFromClock,
  shiftCoversBooking,
} from "./workerShift.utils";
import {
  listWorkerShiftsValidation,
  workerShiftRangeValidation,
  updateWorkerShiftValidation,
} from "./workerShift.validation";

test("worker shift date and clock helpers validate calendar values", () => {
  assert.equal(isValidDateKey("2026-12-02"), true);
  assert.equal(isValidDateKey("2026-02-31"), false);
  assert.equal(minutesFromClock("23:45"), 1425);
  assert.equal(minutesFromClock("24:00"), null);
});

test("worker shift month ranges include every calendar day", () => {
  assert.deepEqual(getMonthDateRange("2026-12"), {
    startDate: "2026-12-01",
    endDate: "2026-12-31",
  });
  assert.deepEqual(getMonthDateRange("2024-02"), {
    startDate: "2024-02-01",
    endDate: "2024-02-29",
  });
  assert.equal(getMonthDateRange("2026-13"), null);
});

test("worker shift listing accepts a month while retaining date queries", () => {
  assert.equal(
    listWorkerShiftsValidation.safeParse({
      query: { month: "2026-12" },
    }).success,
    true,
  );
  assert.equal(
    listWorkerShiftsValidation.safeParse({
      query: { date: "2026-12-07" },
    }).success,
    true,
  );
  assert.equal(
    listWorkerShiftsValidation.safeParse({
      query: { date: "2026-12-07", month: "2026-12" },
    }).success,
    false,
  );
});

test("worker shift range accepts inclusive valid dates and rejects reversed ranges", () => {
  const body = {
    workerId: "64b64c0f1f3a5b1d6e7c8a90",
    societyId: "64b64c0f1f3a5b1d6e7c8a91",
    startDate: "2026-12-01",
    endDate: "2026-12-20",
    startTime: "09:00",
    endTime: "17:00",
  };
  assert.equal(workerShiftRangeValidation.safeParse({ body }).success, true);
  assert.equal(
    workerShiftRangeValidation.safeParse({
      body: { ...body, endDate: "2026-11-30" },
    }).success,
    false,
  );
  assert.equal(
    workerShiftRangeValidation.safeParse({
      body: { ...body, startTime: "21:00", endTime: "09:00" },
    }).success,
    true,
  );
});

test("a shift must cover the entire booking duration", () => {
  assert.equal(shiftCoversBooking("09:00", "17:00", "10:00", 60), true);
  assert.equal(shiftCoversBooking("09:00", "17:00", "16:30", 60), false);
  assert.equal(shiftCoversBooking("09:00", "17:00", "08:59", 30), false);
  assert.equal(shiftCoversBooking("21:00", "09:00", "23:00", 60), true);
  assert.equal(shiftCoversBooking("21:00", "09:00", "02:00", 60), true);
  assert.equal(shiftCoversBooking("21:00", "09:00", "08:30", 60), false);
  assert.equal(shiftCoversBooking("21:00", "21:00", "21:00", 60), false);
});

test("editing a shift accepts overnight hours but rejects equal times", () => {
  const body = {
    workerId: "64b64c0f1f3a5b1d6e7c8a90",
    societyId: "64b64c0f1f3a5b1d6e7c8a91",
    shiftDate: "2026-12-01",
    startTime: "21:00",
    endTime: "09:00",
  };
  assert.equal(
    updateWorkerShiftValidation.safeParse({
      params: { id: "64b64c0f1f3a5b1d6e7c8a92" },
      body,
    }).success,
    true,
  );
  assert.equal(
    updateWorkerShiftValidation.safeParse({
      params: { id: "64b64c0f1f3a5b1d6e7c8a92" },
      body: { ...body, endTime: "21:00" },
    }).success,
    false,
  );
});

test("assignment rejects overlapping bookings but allows adjacent appointments", () => {
  assert.equal(bookingTimesOverlap("10:00", 60, "10:30", 60), true);
  assert.equal(bookingTimesOverlap("10:00", 60, "11:00", 45), false);
  assert.equal(bookingTimesOverlap("10:00", 60, "11:14", 45, 15), true);
  assert.equal(bookingTimesOverlap("10:00", 60, "11:15", 45, 15), false);
  assert.equal(bookingTimesOverlap("bad", 60, "11:00", 45), true);
});

test("travel estimates use society pins and retain the minimum handoff buffer", () => {
  assert.equal(
    estimateTravelBufferMinutes(
      'society-a',
      'society-a',
      undefined,
      undefined,
      15,
    ),
    15,
  );
  assert.equal(
    estimateTravelBufferMinutes(
      'society-a',
      'society-b',
      {latitude: 19, longitude: 72},
      {latitude: 19.07, longitude: 72},
      15,
    ),
    31,
  );
  assert.equal(
    estimateTravelBufferMinutes('society-a', 'society-b', undefined, undefined),
    null,
  );
});

test("auto-assignment respects shift coverage, approved leave, and booking overlap", () => {
  const shift = { startTime: "09:00", endTime: "17:00" };
  const booking = { bookingTime: "10:00", durationMinutes: 60 };

  assert.equal(isWorkerAvailableForBooking(shift, booking, false, []), true);
  assert.equal(
    isWorkerAvailableForBooking(
      shift,
      booking,
      false,
      [{ bookingTime: "08:46", durationMinutes: 60 }],
      15,
    ),
    false,
  );
  assert.equal(
    isWorkerAvailableForBooking(
      shift,
      { bookingTime: "16:30", durationMinutes: 60 },
      false,
      [],
    ),
    false,
  );
  assert.equal(isWorkerAvailableForBooking(shift, booking, true, []), false);
  assert.equal(
    isWorkerAvailableForBooking(shift, booking, false, [
      { bookingTime: "10:30", durationMinutes: 60 },
    ]),
    false,
  );
  assert.equal(
    isWorkerAvailableForBooking(shift, booking, false, [
      { bookingTime: "09:00", durationMinutes: 60 },
    ]),
    true,
  );
  assert.equal(
    isWorkerAvailableForBooking(shift, booking, false, [
      { bookingTime: "12:00" },
    ]),
    false,
  );
});
