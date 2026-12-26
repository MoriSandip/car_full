import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_APP_SETTINGS } from "../Settings/settings.constants";
import { getBookingOperationsBlockReason } from "./bookingOperations.utils";

const operations = DEFAULT_APP_SETTINGS.operations;
const monday = new Date("2026-12-07T00:00:00.000Z");

test("location operating hours block closed days and out-of-hours services", () => {
  assert.match(
    getBookingOperationsBlockReason(operations, monday, "22:00", 30, true) ?? "",
    /fit within/,
  );

  const configured = {
    ...operations,
    businessHours: operations.businessHours.map((hours) =>
      hours.dayOfWeek === 1
        ? { ...hours, opensAt: "09:00", closesAt: "17:00" }
        : hours,
    ),
  };
  assert.match(
    getBookingOperationsBlockReason(configured, monday, "16:30", 60, true) ?? "",
    /fit within/,
  );
  assert.equal(
    getBookingOperationsBlockReason(configured, monday, "16:00", 60, true),
    null,
  );
  assert.match(
    getBookingOperationsBlockReason(
      { ...configured, businessHours: configured.businessHours.map((hours) => ({ ...hours, isOpen: false })) },
      monday,
      "10:00",
      30,
      true,
    ) ?? "",
    /closed/,
  );
});

test("location operating hours allow an optional second shift without opening the gap", () => {
  const configured = {
    ...operations,
    businessHours: operations.businessHours.map((hours) =>
      hours.dayOfWeek === 1
        ? {
            ...hours,
            opensAt: "10:00",
            closesAt: "17:00",
            secondShift: { opensAt: "21:00", closesAt: "23:59" },
          }
        : hours,
    ),
  };

  assert.equal(
    getBookingOperationsBlockReason(configured, monday, "21:00", 60, true),
    null,
  );
  assert.match(
    getBookingOperationsBlockReason(configured, monday, "18:00", 30, true) ?? "",
    /fit within/,
  );
  assert.match(
    getBookingOperationsBlockReason(configured, monday, "23:00", 60, true) ?? "",
    /fit within/,
  );
});

test("location operating hours support services that cross midnight", () => {
  const configured = {
    ...operations,
    businessHours: operations.businessHours.map((hours) =>
      hours.dayOfWeek === 1
        ? { ...hours, opensAt: "21:00", closesAt: "06:00" }
        : hours,
    ),
  };

  assert.equal(
    getBookingOperationsBlockReason(configured, monday, "23:00", 60, true),
    null,
  );
  assert.match(
    getBookingOperationsBlockReason(configured, monday, "20:00", 60, true) ?? "",
    /fit within/,
  );
});

test("admin rescheduling can override operating hours but not system closures", () => {
  assert.equal(
    getBookingOperationsBlockReason(operations, monday, "23:00", 300, true, true),
    null,
  );
  assert.match(
    getBookingOperationsBlockReason(
      { ...operations, holidays: [{ date: "2026-12-07", label: "Public holiday" }] },
      monday,
      "23:00",
      300,
      true,
      true,
    ) ?? "",
    /Public holiday/,
  );
  assert.match(
    getBookingOperationsBlockReason(operations, monday, "invalid", 30, true, true) ?? "",
    /closed/,
  );
});

test("holidays and operational pauses prevent bookings with explicit reasons", () => {
  assert.match(
    getBookingOperationsBlockReason(
      { ...operations, holidays: [{ date: "2026-12-07", label: "Public holiday" }] },
      monday,
      "10:00",
      30,
      true,
    ) ?? "",
    /Public holiday/,
  );
  assert.equal(
    getBookingOperationsBlockReason(
      { ...operations, bookingSuspended: true, suspensionReason: "Site closed" },
      monday,
      "10:00",
      30,
      true,
    ),
    "Site closed",
  );
  assert.match(
    getBookingOperationsBlockReason(
      { ...operations, weatherPause: true, weatherMessage: "Heavy rain" },
      monday,
      "10:00",
      30,
      true,
    ) ?? "",
    /Heavy rain/,
  );
});

test("water shortage permits waterless services but equipment failure pauses all work", () => {
  const noWater = { ...operations, waterAvailable: false };
  assert.match(
    getBookingOperationsBlockReason(noWater, monday, "10:00", 30, true) ?? "",
    /waterless service/,
  );
  assert.equal(
    getBookingOperationsBlockReason(noWater, monday, "10:00", 30, false),
    null,
  );
  assert.match(
    getBookingOperationsBlockReason(
      { ...operations, equipmentAvailable: false },
      monday,
      "10:00",
      30,
      false,
    ) ?? "",
    /maintenance/,
  );
});
