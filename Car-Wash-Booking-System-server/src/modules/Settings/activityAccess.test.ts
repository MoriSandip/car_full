import assert from "node:assert/strict";
import test from "node:test";
import {
  isSuperAdminOnlyRequest,
  isSuperAdminPlatformRequest,
} from "./settings.constants";

test("activity history is limited to Super Admin while page visits can be recorded by users", () => {
  assert.equal(
    isSuperAdminOnlyRequest("GET", "/api/v1/settings/activity-logs", {}),
    true,
  );
  assert.equal(
    isSuperAdminPlatformRequest("GET", "/api/v1/settings/activity-logs", {}),
    true,
  );
  assert.equal(
    isSuperAdminOnlyRequest("POST", "/api/v1/activity/page-view", {}),
    false,
  );
  assert.equal(
    isSuperAdminPlatformRequest("POST", "/api/v1/activity/page-view", {}),
    true,
  );
});
