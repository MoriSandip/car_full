import assert from "node:assert/strict";
import test from "node:test";
import {
  chooseDailyWashService,
  type TDailyWashServiceOption,
} from "./membership.utils";

const activeServices: TDailyWashServiceOption[] = [
  { _id: "service-a", name: "Basic Wash" },
  { _id: "service-b", name: "Premium Wash" },
];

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
