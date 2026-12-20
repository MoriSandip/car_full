import assert from "node:assert/strict";
import test from "node:test";
import { leaveListQueryValidation } from "./leavePayroll.validation";

test("leave list query accepts a task-pause request filter", () => {
  assert.equal(
    leaveListQueryValidation.safeParse({
      query: { status: "Reviewed", requestType: "TaskPause" },
    }).success,
    true,
  );
});

test("leave list query rejects unsupported request types", () => {
  assert.equal(
    leaveListQueryValidation.safeParse({
      query: { requestType: "Other" },
    }).success,
    false,
  );
});
