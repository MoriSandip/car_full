import assert from "node:assert/strict";
import test from "node:test";
import {
  isSuperAdminSetupSecretConfigured,
  isSuperAdminSetupSecretValid,
} from "./superAdminBootstrap.utils";

test("Super Admin setup secret requires a configured secret of 32-256 characters", () => {
  assert.equal(isSuperAdminSetupSecretConfigured(undefined), false);
  assert.equal(isSuperAdminSetupSecretConfigured("short"), false);
  assert.equal(isSuperAdminSetupSecretConfigured("s".repeat(32)), true);
  assert.equal(isSuperAdminSetupSecretConfigured("s".repeat(257)), false);
});

test("Super Admin setup secret accepts only an exact matching value", () => {
  const configuredSecret = "a".repeat(32);
  assert.equal(
    isSuperAdminSetupSecretValid(configuredSecret, configuredSecret),
    true,
  );
  assert.equal(isSuperAdminSetupSecretValid(configuredSecret, "b".repeat(32)), false);
  assert.equal(isSuperAdminSetupSecretValid(undefined, configuredSecret), false);
});
