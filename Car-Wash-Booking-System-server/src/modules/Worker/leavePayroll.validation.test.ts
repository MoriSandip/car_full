import assert from "node:assert/strict";
import test from "node:test";
import Booking from "../Booking/booking.model";
import { LeaveRequest } from "./leaveRequest.model";
import {
  leaveIdValidation,
  leaveListQueryValidation,
  reassignPauseTaskValidation,
} from "./leavePayroll.validation";

test("leave booking references resolve to the registered booking model", () => {
  assert.equal(
    LeaveRequest.schema.path("bookingId")?.options.ref,
    Booking.modelName,
  );
});

test("booking worker references resolve for pause assignment history", () => {
  assert.equal(Booking.schema.path("workerId")?.options.ref, "Worker");
});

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

test("pause task availability lookup validates its request ID", () => {
  assert.equal(
    leaveIdValidation.safeParse({
      params: { id: "507f1f77bcf86cd799439011" },
    }).success,
    true,
  );
  assert.equal(
    leaveIdValidation.safeParse({ params: { id: "invalid" } }).success,
    false,
  );
});

test("approved pause task reassignment validates the replacement worker ID", () => {
  assert.equal(
    reassignPauseTaskValidation.safeParse({
      params: { id: "507f1f77bcf86cd799439011" },
      body: { workerId: "507f191e810c19729de860ea" },
    }).success,
    true,
  );
  assert.equal(
    reassignPauseTaskValidation.safeParse({
      params: { id: "507f1f77bcf86cd799439011" },
      body: { workerId: "invalid" },
    }).success,
    false,
  );
});
