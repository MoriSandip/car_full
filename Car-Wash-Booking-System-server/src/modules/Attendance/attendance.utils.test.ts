import assert from "node:assert/strict";
import test from "node:test";
import {
  ATTENDANCE_GEOFENCE_RADIUS_METERS,
  distanceBetweenCoordinatesMeters,
  isWithinAttendanceGeofence,
} from "./attendance.utils";
import { AttendanceValidation } from "./attendance.validation";

test("GPS distance and configurable attendance radius use metres", () => {
  const samePoint = distanceBetweenCoordinatesMeters(19.076, 72.8777, 19.076, 72.8777);
  const nearbyPoint = distanceBetweenCoordinatesMeters(19.076, 72.8777, 19.077, 72.8777);

  assert.equal(samePoint, 0);
  assert.ok(nearbyPoint > 100 && nearbyPoint < 120);
  assert.ok(ATTENDANCE_GEOFENCE_RADIUS_METERS === 400 || ATTENDANCE_GEOFENCE_RADIUS_METERS === 500);
  assert.equal(isWithinAttendanceGeofence(400, 400), true);
  assert.equal(isWithinAttendanceGeofence(400.01, 400), false);
  assert.equal(isWithinAttendanceGeofence(500, 500), true);
  assert.equal(isWithinAttendanceGeofence(500.01, 500), false);
  assert.equal(isWithinAttendanceGeofence(Number.NaN), false);
});

test("attendance punch requires valid current latitude and longitude", () => {
  const validPunch = {
    body: {
      selfie: "data:image/jpeg;base64,QQ==",
      latitude: 19.076,
      longitude: 72.8777,
    },
  };

  assert.equal(
    AttendanceValidation.punchValidationSchema.parse(validPunch).body.latitude,
    19.076,
  );
  assert.throws(() =>
    AttendanceValidation.punchValidationSchema.parse({
      body: { ...validPunch.body, latitude: undefined },
    }),
  );
  assert.throws(() =>
    AttendanceValidation.punchValidationSchema.parse({
      body: { ...validPunch.body, longitude: 181 },
    }),
  );
});
