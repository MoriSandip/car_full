import { test, expect } from "@playwright/test";
import { assertMutationEnvironment } from "../helpers/mutationGuard";

test.describe("Mutation environment guard @mutations", () => {
  test("mutation suites are disabled until a disposable environment is explicitly configured", () => {
    expect(() => assertMutationEnvironment()).toThrow(/disabled|E2E_MUTATIONS_ALLOWED/i);
  });

  test("production hosts are rejected even if mutation mode is enabled", () => {
    const previousAllowed = process.env.E2E_MUTATIONS_ALLOWED;
    const previousBase = process.env.E2E_BASE_URL;
    const previousApi = process.env.E2E_API_BASE_URL;
    const previousRunId = process.env.E2E_TEST_RUN_ID;
    const previousAllowlist = process.env.E2E_MUTATION_HOST_ALLOWLIST;
    try {
      process.env.E2E_MUTATIONS_ALLOWED = "true";
      process.env.E2E_BASE_URL = "https://app.example.com";
      process.env.E2E_API_BASE_URL = "https://api.example.com/api/v1";
      process.env.E2E_TEST_RUN_ID = "safety-only";
      process.env.E2E_MUTATION_HOST_ALLOWLIST = "localhost,127.0.0.1";
      expect(() => assertMutationEnvironment()).toThrow(/Refusing mutation automation|allowlist/i);
    } finally {
      if (previousAllowed === undefined) delete process.env.E2E_MUTATIONS_ALLOWED;
      else process.env.E2E_MUTATIONS_ALLOWED = previousAllowed;
      if (previousBase === undefined) delete process.env.E2E_BASE_URL;
      else process.env.E2E_BASE_URL = previousBase;
      if (previousApi === undefined) delete process.env.E2E_API_BASE_URL;
      else process.env.E2E_API_BASE_URL = previousApi;
      if (previousRunId === undefined) delete process.env.E2E_TEST_RUN_ID;
      else process.env.E2E_TEST_RUN_ID = previousRunId;
      if (previousAllowlist === undefined) delete process.env.E2E_MUTATION_HOST_ALLOWLIST;
      else process.env.E2E_MUTATION_HOST_ALLOWLIST = previousAllowlist;
    }
  });
});
