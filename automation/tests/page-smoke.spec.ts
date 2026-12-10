import { test, expect } from "@playwright/test";
import { hasCredentials, login } from "../helpers/auth";
import { allPages, type PageEntry } from "../data/pageMatrix";

const groups = new Map<string, PageEntry[]>();
for (const entry of allPages) {
  const existing = groups.get(entry.role) ?? [];
  existing.push(entry);
  groups.set(entry.role, existing);
}

test.describe("Field and page smoke coverage", () => {
  for (const [role, entries] of groups) {
    test.describe(`${role} pages`, () => {
      test.beforeEach(async ({ page }) => {
        if (!hasCredentials(role as "admin" | "superadmin" | "customer" | "worker")) {
          test.skip();
        }
        await login(page, role as "admin" | "superadmin" | "customer" | "worker");
      });

      for (const entry of entries) {
        test(`${entry.name} ${entry.path} ${entry.tag}`, async ({ page }, testInfo) => {
          const consoleErrors: string[] = [];
          page.on("console", (message) => {
            if (message.type() === "error") consoleErrors.push(message.text());
          });
          await page.goto(entry.path);
          await page.waitForLoadState("networkidle");
          await expect(page.locator("body")).toBeVisible();

          const url = page.url();
          expect(url).not.toContain("Unable");

          const fields = await page
            .locator("input, textarea, select, button")
            .evaluateAll((elements) =>
              elements
                .map((element) => {
                  const html = element as HTMLElement;
                  return {
                    tag: html.tagName.toLowerCase(),
                    type: (html as HTMLInputElement).type ?? "",
                    name: html.getAttribute("name") ?? "",
                    id: html.id ?? "",
                    ariaLabel:
                      html.getAttribute("aria-label") ??
                      html.getAttribute("placeholder") ??
                      "",
                  };
                })
                .filter(
                  (field, index, fields) =>
                    fields.findIndex(
                      (candidate) =>
                        candidate.tag === field.tag &&
                        candidate.type === field.type &&
                        candidate.name === field.name &&
                        candidate.id === field.id &&
                        candidate.ariaLabel === field.ariaLabel,
                    ) === index,
                ),
            );

          await testInfo.attach("field-inventory", {
            body: Buffer.from(JSON.stringify(fields, null, 2)),
            contentType: "application/json",
          });

          const submitButton = page
            .locator('form button[type="submit"], button[type="submit"]')
            .first();
          const validationSnapshot = { invalidFields: 0, attempted: false };
          if (await submitButton.count()) {
            validationSnapshot.attempted = true;
            await submitButton.click();
            await page.waitForTimeout(300);
            validationSnapshot.invalidFields = await page
              .locator(":invalid")
              .count();
          }
          await testInfo.attach("validation-snapshot", {
            body: Buffer.from(JSON.stringify(validationSnapshot, null, 2)),
            contentType: "application/json",
          });

          const isLoading = await page
            .getByText(/loading|please wait/i)
            .count();
          expect(isLoading).toBeLessThanOrEqual(1);
          expect(consoleErrors).toEqual([]);
        });
      }
    });
  }
});
