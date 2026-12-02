import assert from "node:assert/strict";
import test from "node:test";
import {
  escapeActivitySearch,
  getActivityPath,
  getActivitySource,
  sanitizeActivityPagePath,
} from "./activityLog.utils";

test("activity source accepts only the known client platforms", () => {
  assert.equal(getActivitySource("web"), "web");
  assert.equal(getActivitySource("mobile"), "mobile");
  assert.equal(getActivitySource("desktop"), "unknown");
  assert.equal(getActivitySource(undefined), "unknown");
});

test("activity search text is escaped before it becomes a regex", () => {
  assert.equal(escapeActivitySearch("user+name@example.com"), "user\\+name@example\\.com");
});

test("activity routes omit query parameters and normalize record identifiers", () => {
  assert.equal(
    getActivityPath("/api/v1/customers/64b64c0f1f3a5b1d6e7c8a90?search=private"),
    "/customers/:id",
  );
  assert.equal(
    getActivityPath("/api/v1/bookings/64b64c0f1f3a5b1d6e7c8a90"),
    "/bookings/:id",
  );
});

test("page activity path removes record IDs and bounds the stored path", () => {
  assert.equal(
    sanitizeActivityPagePath("/dashboard/customers/64b64c0f1f3a5b1d6e7c8a90"),
    "/dashboard/customers/:id",
  );
  assert.equal(sanitizeActivityPagePath(`/${"a".repeat(400)}`).length, 300);
});
