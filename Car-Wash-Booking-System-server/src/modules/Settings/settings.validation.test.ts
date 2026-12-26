import assert from "node:assert/strict";
import test from "node:test";
import {
  adminUserRoleSchema,
  adminUsersQuerySchema,
  adminAuditLogQuerySchema,
  activityLogQuerySchema,
  createRoleSchema,
  updateRoleSchema,
  updateConfigSchema,
  updateAdminAccountSchema,
} from "./settings.validation";
import {
  ADMIN_PERMISSION_MODULES,
  DEFAULT_APP_SETTINGS,
} from "./settings.constants";

const id = "0123456789abcdef01234567";

test("administrator roles can save announcement view and manage permissions", () => {
  const permissions = Object.fromEntries(
    ADMIN_PERMISSION_MODULES.map((module) => [
      module,
      { view: false, manage: false },
    ]),
  );
  permissions.announcements = { view: true, manage: true };

  assert.equal(
    createRoleSchema.safeParse({
      body: { name: "Announcement Admin", permissions },
    }).success,
    true,
  );
  assert.equal(
    updateRoleSchema.safeParse({
      params: { id },
      body: { permissions },
    }).success,
    true,
  );
});

test("company admin access requires a company and permission role", () => {
  const result = adminUserRoleSchema.safeParse({
    params: { id },
    body: { adminRoleId: id, companyId: id },
  });

  assert.equal(result.success, true);
});

test("company admin access cannot be cleared or assigned as Super Admin", () => {
  for (const body of [
    { adminRoleId: null, companyId: id },
    { adminRoleId: id },
  ]) {
    assert.equal(
      adminUserRoleSchema.safeParse({ params: { id }, body }).success,
      false,
    );
  }
});

test("administrator edits accept profile fields and require company and role together", () => {
  assert.equal(
    updateAdminAccountSchema.safeParse({
      params: { id },
      body: { name: "Updated Admin", phone: "1234567890" },
    }).success,
    true,
  );
  assert.equal(
    updateAdminAccountSchema.safeParse({
      params: { id },
      body: { companyId: id },
    }).success,
    false,
  );
  assert.equal(
    updateAdminAccountSchema.safeParse({
      params: { id },
      body: { companyId: id, adminRoleId: id },
    }).success,
    true,
  );
});

test("administrator and log listing queries allow only supported sort fields", () => {
  assert.equal(
    adminUsersQuerySchema.safeParse({
      query: { page: 1, limit: 25, sortBy: "email", sortOrder: "asc" },
    }).success,
    true,
  );
  assert.equal(
    adminUsersQuerySchema.safeParse({
      query: { page: 1, limit: 25, sortBy: "password" },
    }).success,
    false,
  );
  assert.equal(
    adminAuditLogQuerySchema.safeParse({
      query: { page: 1, limit: 25, sortBy: "action", sortOrder: "desc" },
    }).success,
    true,
  );
  assert.equal(
    activityLogQuerySchema.safeParse({
      query: { page: 1, limit: 25, sortBy: "path", sortOrder: "asc" },
    }).success,
    true,
  );
  assert.equal(
    activityLogQuerySchema.safeParse({
      query: { page: 1, limit: 25, sortBy: "password" },
    }).success,
    false,
  );
});

test("location operating hours accept non-overlapping day and night windows", () => {
  const settings = {
    ...DEFAULT_APP_SETTINGS,
    operations: {
      ...DEFAULT_APP_SETTINGS.operations,
      businessHours: DEFAULT_APP_SETTINGS.operations.businessHours.map((day) =>
        day.dayOfWeek === 1
          ? {
              ...day,
              opensAt: "10:00",
              closesAt: "17:00",
              secondShift: { opensAt: "21:00", closesAt: "23:00" },
            }
          : day,
      ),
    },
  };

  assert.equal(
    updateConfigSchema.safeParse({ body: { settings } }).success,
    true,
  );
  assert.equal(
    updateConfigSchema.safeParse({
      body: {
        settings: {
          ...settings,
          operations: {
            ...settings.operations,
            businessHours: settings.operations.businessHours.map((day) =>
              day.dayOfWeek === 1
                ? {
                    ...day,
                    secondShift: { opensAt: "16:00", closesAt: "20:00" },
                  }
                : day,
            ),
          },
        },
      },
    }).success,
    false,
  );
});

test("location operating hours accept an overnight window", () => {
  const settings = {
    ...DEFAULT_APP_SETTINGS,
    operations: {
      ...DEFAULT_APP_SETTINGS.operations,
      businessHours: DEFAULT_APP_SETTINGS.operations.businessHours.map((day) =>
        day.dayOfWeek === 1
          ? { ...day, opensAt: "21:00", closesAt: "06:00" }
          : day,
      ),
    },
  };

  assert.equal(
    updateConfigSchema.safeParse({ body: { settings } }).success,
    true,
  );
});
