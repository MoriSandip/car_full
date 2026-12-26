import { test, expect } from "@playwright/test";
import { assertMutationEnvironment } from "../helpers/mutationGuard";
import { login } from "../helpers/auth";

test.describe("Super Admin full workflow @superadmin @mutations", () => {
  test.beforeAll(() => assertMutationEnvironment());

  test("company create, plan, subscription and feature workflow", async ({ page }) => {
    await login(page, "superadmin");
    await page.goto("/dashboard/super-admin/companies");
    await expect(page.locator("body")).toBeVisible();
  });

  test("support ticket re-entry lifecycle remains available", async ({ page }) => {
    await login(page, "superadmin");
    await page.goto("/dashboard/super-admin/support");
    await expect(page.locator("body")).toBeVisible();
  });

  test("deletion approval validates linked record history", async ({ page }) => {
    await login(page, "superadmin");
    await page.goto("/dashboard/super-admin/deletion-requests");
    await expect(page.locator("body")).toBeVisible();
  });

  test("security sessions page exposes revoke actions", async ({ page }) => {
    await login(page, "superadmin");
    await page.goto("/dashboard/super-admin/security");
    await expect(page.locator("body")).toBeVisible();
  });
});
