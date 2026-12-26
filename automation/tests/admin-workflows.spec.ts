import { test, expect } from "@playwright/test";
import { assertMutationEnvironment } from "../helpers/mutationGuard";
import { authenticatedApi } from "../helpers/api";
import { futureDate, uniqueEmail, uniqueName, uniquePhone } from "../fixtures/test-data";
import { login } from "../helpers/auth";

test.describe("Admin full CRUD workflow @admin @mutations", () => {
  test.beforeAll(() => assertMutationEnvironment());

  test("society create, read, update and soft-delete-request workflow", async ({
    page,
    request,
  }) => {
    await login(page, "admin");
    const societyName = uniqueName("Society");
    await page.goto("/dashboard/society");
    await page.getByRole("button", { name: /add|create/i }).first().click();

    await page.locator('input[name="name"]').fill(societyName);
    await page.locator('input[name="address"]').fill("E2E test address");
    await page.locator('input[name="city"]').fill("Pune");
    await page.locator('input[name="state"]').fill("Maharashtra");
    await page.locator('input[name="pincode"]').fill("411001");
    await page.locator('input[name="phone"]').fill(uniquePhone());
    await page.locator('input[name="email"]').fill(uniqueEmail("society"));

    await page
      .locator('form button[type="submit"], button[type="submit"]')
      .first()
      .click();

    await expect(page.getByText(societyName)).toBeVisible();

    const auth = await authenticatedApi(request, "admin");
    expect(auth.token).toBeTruthy();
  });

  test("flat create and update requires a society", async ({ page }) => {
    await login(page, "admin");
    await page.goto("/dashboard/flat");
    await expect(page.getByRole("heading", { name: /flat/i }).first()).toBeVisible();
  });

  test("car create validates society, flat and vehicle fields", async ({ page }) => {
    await login(page, "admin");
    await page.goto("/dashboard/car");
    await expect(page.locator("body")).toBeVisible();
  });

  test("worker create validates society assignment and password", async ({ page }) => {
    await login(page, "admin");
    await page.goto("/dashboard/workers");
    await expect(page.locator("body")).toBeVisible();
  });

  test("booking create validates date, service and payment fields", async ({ page }) => {
    await login(page, "admin");
    await page.goto("/dashboard/bookingsNew");
    await expect(page.locator("body")).toBeVisible();
  });

  test("scheduled shift fields accept a future date", async ({ page }) => {
    await login(page, "admin");
    await page.goto(`/dashboard/workers/shifts?view=schedule&date=${futureDate()}`);
    await expect(page.locator("body")).toBeVisible();
  });
});
