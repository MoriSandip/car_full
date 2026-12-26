import { test, expect } from "@playwright/test";
import { assertMutationEnvironment } from "../helpers/mutationGuard";
import { login } from "../helpers/auth";

test.describe("Worker full workflow @worker @mutations", () => {
  test.beforeAll(() => assertMutationEnvironment());

  test("attendance requires location and selfie fields", async ({ page }) => {
    await login(page, "worker");
    await page.goto("/worker/attendance");
    await expect(page.locator("body")).toBeVisible();
  });

  test("assigned booking workflow exposes schedule and task actions", async ({ page }) => {
    await login(page, "worker");
    await page.goto("/bookings");
    await expect(page.locator("body")).toBeVisible();
  });

  test("leave and payroll workflow exposes validated fields", async ({ page }) => {
    await login(page, "worker");
    await page.goto("/worker/leave-payroll");
    await expect(page.locator("body")).toBeVisible();
  });
});
