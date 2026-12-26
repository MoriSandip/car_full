import assert from "node:assert/strict";
import test from "node:test";
import { createComplimentaryWashServiceValidationSchema } from "./complimentaryWashService.validation";

test("free wash service validation defaults its status and water requirement", () => {
  const parsed = createComplimentaryWashServiceValidationSchema.parse({
    body: {
      name: "Interior vacuum",
      durationMinutes: 25,
    },
  });

  assert.equal(parsed.body.status, "Active");
  assert.equal(parsed.body.requiresWater, true);
});

test("free wash service validation rejects a non-positive duration", () => {
  assert.throws(() =>
    createComplimentaryWashServiceValidationSchema.parse({
      body: {
        name: "Interior vacuum",
        durationMinutes: 0,
      },
    }),
  );
});
