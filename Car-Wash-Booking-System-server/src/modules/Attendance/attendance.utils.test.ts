import assert from "node:assert/strict";
import test from "node:test";
import {
  distanceBetweenCoordinatesMeters,
  isWithinAttendanceGeofence,
} from "./attendance.utils";

test("GPS distance and fixed attendance radius use metres", () => {
  const samePoint = distanceBetweenCoordinatesMeters(19.076, 72.8777, 19.076, 72.8777);
  const nearbyPoint = distanceBetweenCoordinatesMeters(19.076, 72.8777, 19.077, 72.8777);

  assert.equal(samePoint, 0);
  assert.ok(nearbyPoint > 100 && nearbyPoint < 120);
  assert.equal(isWithinAttendanceGeofence(150), true);
  assert.equal(isWithinAttendanceGeofence(150.01), false);
  assert.equal(isWithinAttendanceGeofence(Number.NaN), false);
});
