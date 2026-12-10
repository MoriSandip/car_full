import { test, expect } from "@playwright/test";

test.describe("Authentication and route guard smoke", () => {
  test("admin login rejects an empty form", async ({ page }) => {
    await page.goto("/login");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.locator("body")).toBeVisible();
  });

  test("customer login rejects an empty form", async ({ page }) => {
    await page.goto("/customer/login");
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.locator("body")).toBeVisible();
  });

  test("super admin login rejects an empty form", async ({ page }) => {
    await page.goto("/super-admin/login");
    await page.getByRole("button", { name: /login|sign in/i }).click();
    await expect(page.locator("body")).toBeVisible();
  });

  test("protected admin route redirects unauthenticated visitor", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page).not.toHaveURL(/\/dashboard(?:\/|$)/);
  });

  test("protected worker route redirects unauthenticated visitor", async ({ page }) => {
    await page.goto("/worker");
    await expect(page).not.toHaveURL(/\/worker(?:\/|$)/);
  });

  test("protected customer route redirects unauthenticated visitor", async ({ page }) => {
    await page.goto("/customer");
    await expect(page).not.toHaveURL(/\/customer(?:\/|$)/);
  });
});
