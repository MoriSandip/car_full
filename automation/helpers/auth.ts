import { type Page, expect } from "@playwright/test";
import type { Role } from "../data/pageMatrix";

const credentials: Record<Role, { email: string; password: string }> = {
  superadmin: {
    email: process.env.E2E_SUPERADMIN_EMAIL ?? "",
    password: process.env.E2E_SUPERADMIN_PASSWORD ?? "",
  },
  admin: {
    email: process.env.E2E_ADMIN_EMAIL ?? "",
    password: process.env.E2E_ADMIN_PASSWORD ?? "",
  },
  customer: {
    email: process.env.E2E_CUSTOMER_EMAIL ?? "",
    password: process.env.E2E_CUSTOMER_PASSWORD ?? "",
  },
  worker: {
    email: process.env.E2E_WORKER_EMAIL ?? "",
    password: process.env.E2E_WORKER_PASSWORD ?? "",
  },
};

export const login = async (page: Page, role: Role) => {
  const account = credentials[role];
  if (!account.email || !account.password) {
    throw new Error(
      `Missing E2E_${role.toUpperCase()}_EMAIL or E2E_${role.toUpperCase()}_PASSWORD.`,
    );
  }

  await page.goto(role === "superadmin" ? "/super-admin/login" : role === "customer" ? "/customer/login" : "/login");
  const email = page.locator('input[type="email"], input[name*="email" i]').first();
  const password = page.locator('input[type="password"], input[name*="password" i]').first();
  await expect(email).toBeVisible();
  await expect(password).toBeVisible();
  await email.fill(account.email);
  await password.fill(account.password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForLoadState("networkidle");
};

export const hasCredentials = (role: Role) =>
  Boolean(credentials[role].email && credentials[role].password);
