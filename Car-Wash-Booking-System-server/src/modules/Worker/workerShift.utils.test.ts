import assert from "node:assert/strict";
import test from "node:test";
import {
  bookingTimesOverlap,
  isValidDateKey,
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
  assert.equal(bookingTimesOverlap("bad", 60, "11:00", 45), true);
});
