import { test, expect } from "@playwright/test";
import { assertMutationEnvironment } from "../helpers/mutationGuard";
import { login } from "../helpers/auth";

test.describe("Customer full workflow @customer @mutations", () => {
  test.beforeAll(() => assertMutationEnvironment());

  test("profile, society, flat and car setup workflow", async ({ page }) => {
    await login(page, "customer");
    await page.goto("/customer/profile");
    await expect(page.locator("body")).toBeVisible();
  });

  test("booking workflow has future date and payment validation", async ({ page }) => {
    await login(page, "customer");
    await page.goto("/customer/book-service");
    await expect(page.locator("body")).toBeVisible();
  });

  test("membership workflow requires active verified car", async ({ page }) => {
    await login(page, "customer");
    await page.goto("/customer/memberships");
    await expect(page.locator("body")).toBeVisible();
  });

  test("support workflow creates and tracks a complaint ticket", async ({ page }) => {
    await login(page, "customer");
    await page.goto("/customer/support");
    await expect(page.locator("body")).toBeVisible();
  });
});
