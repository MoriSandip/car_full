import assert from "node:assert/strict";
import test from "node:test";
import {
  bookingTimesOverlap,
  estimateTravelBufferMinutes,
  isValidDateKey,
  isWorkerAvailableForBooking,
  minutesFromClock,
  shiftCoversBooking,
} from "./workerShift.utils";

test("worker shift date and clock helpers validate calendar values", () => {
  assert.equal(isValidDateKey("2026-12-02"), true);
  assert.equal(isValidDateKey("2026-02-31"), false);
  assert.equal(minutesFromClock("23:45"), 1425);
  assert.equal(minutesFromClock("24:00"), null);
});

test("a shift must cover the entire booking duration", () => {
  assert.equal(shiftCoversBooking("09:00", "17:00", "10:00", 60), true);
  assert.equal(shiftCoversBooking("09:00", "17:00", "16:30", 60), false);
  assert.equal(shiftCoversBooking("09:00", "17:00", "08:59", 30), false);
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
