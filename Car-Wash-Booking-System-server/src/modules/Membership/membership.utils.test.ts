import assert from "node:assert/strict";
import test from "node:test";
import {
  calculateAvailableMembershipWashes,
  calculateMembershipEndDate,
  chooseDailyWashService,
  type TDailyWashServiceOption,
} from "./membership.utils";

const activeServices: TDailyWashServiceOption[] = [
  { _id: "service-a", name: "Basic Wash" },
  { _id: "service-b", name: "Premium Wash" },
];

test("membership duration counts the start date as day one across month boundaries", () => {
  assert.equal(
    calculateMembershipEndDate(
      new Date("2026-12-25T00:00:00.000Z"),
      30,
    ).toISOString(),
    "2027-01-23T23:59:59.999Z",
  );
  assert.equal(
    calculateMembershipEndDate(
      new Date("2026-12-25T00:00:00.000Z"),
      1,
    ).toISOString(),
    "2026-12-25T23:59:59.999Z",
  );
});

test("available wash count subtracts completed washes only", () => {
  assert.equal(calculateAvailableMembershipWashes(30, 2), 28);
});

test("daily wash fallback prefers an active service listed on the plan", () => {
  assert.equal(
    chooseDailyWashService(activeServices, ["Premium Wash"])?.name,
    "Premium Wash",
  );
});

test("daily wash fallback uses the first active service when no plan service matches", () => {
  assert.equal(
    chooseDailyWashService(activeServices, ["Interior Cleaning"])?.name,
    "Basic Wash",
  );
});

test("daily wash fallback returns no service when none are active", () => {
  assert.equal(chooseDailyWashService([], []), undefined);
});
