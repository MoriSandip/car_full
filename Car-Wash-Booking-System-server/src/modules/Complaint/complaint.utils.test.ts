import assert from "node:assert/strict";
import test from "node:test";
import {
  hasUnreadAdminUpdate,
  isComplaintUnreadByAdmin,
} from "./complaint.utils";

test("a complaint stays new for Admin until it is viewed after the customer message", () => {
  const customerMessageAt = new Date("2026-01-02T10:00:00Z");

  assert.equal(isComplaintUnreadByAdmin(customerMessageAt), true);
  assert.equal(
    isComplaintUnreadByAdmin(
      customerMessageAt,
      new Date("2026-01-02T09:59:59Z"),
    ),
    true,
  );
  assert.equal(
    isComplaintUnreadByAdmin(
      customerMessageAt,
      new Date("2026-01-02T10:00:00Z"),
    ),
    false,
  );
});

test("customer support updates are unread only when Admin activity is newer than the customer view", () => {
  const adminViewedAt = new Date("2026-01-02T10:00:00Z");

  assert.equal(hasUnreadAdminUpdate(adminViewedAt), true);
  assert.equal(
    hasUnreadAdminUpdate(adminViewedAt, null, new Date("2026-01-02T10:00:01Z")),
    false,
  );
  assert.equal(
    hasUnreadAdminUpdate(
      adminViewedAt,
      new Date("2026-01-02T10:00:02Z"),
      new Date("2026-01-02T10:00:01Z"),
    ),
    true,
  );
});
