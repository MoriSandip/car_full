import assert from "node:assert/strict";
import test from "node:test";
import { normalizeSupportSandboxIndexOptions } from "./companySupportSandbox.service";

test("support sandbox index options omit null unique flags", () => {
  assert.deepEqual(
    normalizeSupportSandboxIndexOptions({
      background: true,
      unique: null,
      name: "companyId_1",
    }),
    {
      background: true,
      name: "companyId_1",
    },
  );
});

test("support sandbox index options preserve boolean unique flags", () => {
  assert.deepEqual(
    normalizeSupportSandboxIndexOptions({unique: false}),
    {unique: false},
  );
  assert.deepEqual(
    normalizeSupportSandboxIndexOptions({unique: true}),
    {unique: true},
  );
});
