import assert from "node:assert/strict";
import test from "node:test";
import {
  isCompanySupportRequestAdminEndpoint,
  companyFeaturesForPath,
  adminPermissionForPath,
  adminPermissionsForPath,
  isCompanySelfServiceEndpoint,
  isSuperAdminOnlyRequest,
  isSupportPageRequestAllowed,
  supportModeAdminPermissions,
  isDataDeletionRequestAdminEndpoint,
} from "./settings.constants";
import {
  defaultCompanyFeatures,
  companyFeaturesWithDefaults,
  isCarQrWorkflowEnabled,
  restrictCompanyFeaturesToPlan,
} from "../Company/saas.types";

test("company feature mapping covers shared customer, worker, and admin module routes", () => {
  assert.deepEqual(companyFeaturesForPath("/api/v1/cars/my"), ["societies"]);
  assert.deepEqual(companyFeaturesForPath("/api/v1/customers"), ["customers"]);
  assert.deepEqual(
    companyFeaturesForPath("/api/v1/customers/507f1f77bcf86cd799439011"),
    ["customers"],
  );
  assert.deepEqual(companyFeaturesForPath("/api/v1/customers/me"), ["customers"]);
  assert.deepEqual(companyFeaturesForPath("/api/v1/user"), ["userManagement"]);
  assert.deepEqual(companyFeaturesForPath("/api/v1/memberships/mine"), [
    "memberships",
  ]);
  assert.deepEqual(
    companyFeaturesForPath("/api/v1/complimentary-wash-services"),
    ["bookings", "memberships"],
  );
  assert.deepEqual(companyFeaturesForPath("/api/v1/workers/dashboard"), [
    "bookings",
    "workers",
  ]);
  assert.deepEqual(
    companyFeaturesForPath("/api/v1/workers/cash-transactions"),
    ["payments", "workers"],
  );
  assert.deepEqual(companyFeaturesForPath("/api/v1/workers/shifts"), [
    "workers",
  ]);
  assert.deepEqual(companyFeaturesForPath("/api/v1/workers/attendance/punch-in"), [
    "workers",
    "attendance",
  ]);
  assert.deepEqual(companyFeaturesForPath("/api/v1/workers"), [
    "workers",
    "employeeManagement",
  ]);
  assert.deepEqual(companyFeaturesForPath("/api/v1/workers/stats"), [
    "workers",
    "employeeManagement",
  ]);
  assert.deepEqual(companyFeaturesForPath("/api/v1/workers/payroll"), [
    "workers",
    "payroll",
  ]);
  assert.deepEqual(companyFeaturesForPath("/api/v1/workers/leaves"), [
    "workers",
    "leaveManagement",
  ]);
  assert.deepEqual(companyFeaturesForPath("/api/v1/cars/abc/qr"), [
    "societies",
    "customerCarQr",
    "workerCarScan",
  ]);
  assert.deepEqual(
    companyFeaturesForPath(
      "/api/v1/workers/assigned-bookings/abc/verify-vehicle",
    ),
    ["bookings", "workers", "workerCarScan"],
  );
  assert.deepEqual(
    companyFeaturesForPath(
      "/api/v1/bookings/abc",
      "PATCH",
      { bookingDate: "2026-12-10", bookingTime: "10:00" },
      "admin",
    ),
    ["bookings", "taskRescheduling"],
  );
  assert.deepEqual(
    companyFeaturesForPath(
      "/api/v1/bookings/abc",
      "PATCH",
      { bookingDate: "2026-12-10", bookingTime: "10:00" },
      "CUSTOMER",
    ),
    ["bookings"],
  );
  assert.deepEqual(
    companyFeaturesForPath("/api/v1/bookings/abc", "PATCH", {
      status: "Confirmed",
    }),
    ["bookings"],
  );
  assert.deepEqual(companyFeaturesForPath("/api/v1/companies/reports"), [
    "reports",
    "adminReports",
  ]);
  assert.deepEqual(
    companyFeaturesForPath("/api/v1/companies/reports/export"),
    ["reports", "adminReports", "dataImportExport"],
  );
  assert.deepEqual(companyFeaturesForPath("/api/v1/settings/me/access"), []);
  assert.deepEqual(companyFeaturesForPath("/api/v1/settings/app"), [
    "adminSettings",
  ]);
  assert.deepEqual(
    companyFeaturesForPath("/api/v1/notifications/announcements"),
    ["announcements"],
  );
  assert.deepEqual(companyFeaturesForPath("/api/v1/complaints"), [
    "support",
    "complaints",
  ]);
  assert.deepEqual(companyFeaturesForPath("/api/v1/workers/me"), []);
  assert.deepEqual(
    companyFeaturesForPath("/api/v1/companies/support-requests/mine"),
    ["support"],
  );
});

test("company feature overrides cannot enable modules excluded from the subscription plan", () => {
  const requestedFeatures = {
    ...defaultCompanyFeatures(),
    support: true,
    inventory: false,
  };
  const planFeatures = {
    ...defaultCompanyFeatures(),
    support: false,
  };

  assert.deepEqual(
    restrictCompanyFeaturesToPlan(requestedFeatures, planFeatures),
    {
      ...defaultCompanyFeatures(),
      support: false,
      inventory: false,
    },
  );
  assert.equal(
    restrictCompanyFeaturesToPlan(requestedFeatures, { support: true }).bookings,
    false,
  );
  assert.equal(
    restrictCompanyFeaturesToPlan(
      { ...defaultCompanyFeatures(), locationBasedAttendance: true },
      { ...defaultCompanyFeatures(), locationBasedAttendance: false },
    ).locationBasedAttendance,
    false,
  );
});

test("announcement access remains enabled for existing companies unless explicitly disabled", () => {
  assert.equal(defaultCompanyFeatures().announcements, true);
  assert.equal(
    companyFeaturesWithDefaults({ bookings: false }).announcements,
    true,
  );
  assert.equal(
    companyFeaturesWithDefaults({ announcements: false }).announcements,
    false,
  );
});

test("normal company defaults include core booking operations and exclude premium modules", () => {
  const features = defaultCompanyFeatures();
  for (const coreFeature of [
    "bookings",
    "customers",
    "societies",
    "workers",
    "memberships",
    "payments",
    "attendance",
    "employeeManagement",
  ] as const) {
    assert.equal(features[coreFeature], true);
  }
  assert.equal(features.locationBasedAttendance, true);
  for (const premiumFeature of [
    "userManagement",
    "inventory",
    "offers",
    "reports",
    "complaints",
    "payroll",
    "leaveManagement",
    "adminReports",
    "adminSettings",
    "automaticTaskAssignment",
    "taskRescheduling",
    "dataImportExport",
    "customerCarQr",
    "workerCarScan",
  ] as const) {
    assert.equal(features[premiumFeature], false);
  }
});

test("core company CRUD and support routes map to Admin role permissions", () => {
  const adminModules = [
    ["/api/v1/societies", "societies"],
    ["/api/v1/flats", "flats"],
    ["/api/v1/cars", "cars"],
    ["/api/v1/customers", "customers"],
    ["/api/v1/workers", "workers"],
    ["/api/v1/bookings", "bookings"],
    ["/api/v1/plans", "memberships"],
    ["/api/v1/complimentary-wash-services", "services"],
    ["/api/v1/notifications/announcements", "announcements"],
  ] as const;
  for (const [path, module] of adminModules) {
    assert.equal(adminPermissionForPath(path), module);
  }
  assert.equal(
    adminPermissionForPath("/api/v1/notifications/announcements"),
    "announcements",
  );
  assert.deepEqual(
    adminPermissionsForPath("/api/v1/notifications/announcements", "GET"),
    ["announcements"],
  );
  assert.deepEqual(
    adminPermissionsForPath("/api/v1/notifications/announcements", "POST"),
    ["announcements"],
  );
  assert.equal(
    adminPermissionForPath("/api/v1/companies/support-requests/mine"),
    "support",
  );
});

test("worker statistics accept either dashboard or worker-view Admin permission", () => {
  assert.deepEqual(
    adminPermissionsForPath("/api/v1/workers/stats", "GET"),
    ["dashboard", "workers"],
  );
  assert.deepEqual(
    adminPermissionsForPath("/api/v1/workers/stats", "POST"),
    ["dashboard"],
  );
  assert.deepEqual(adminPermissionsForPath("/api/v1/workers"), ["workers"]);
});

test("company Admin deletion requests are self-service endpoints", () => {
  assert.equal(
    isDataDeletionRequestAdminEndpoint("POST", "/companies/deletion-requests"),
    true,
  );
  assert.equal(
    isDataDeletionRequestAdminEndpoint("GET", "/companies/deletion-requests/mine"),
    true,
  );
  assert.equal(
    isDataDeletionRequestAdminEndpoint(
      "POST",
      "/companies/deletion-requests/mine/abc/cancel",
    ),
    true,
  );
  assert.equal(
    isDataDeletionRequestAdminEndpoint(
      "PATCH",
      "/companies/deletion-requests/abc/approve",
    ),
    false,
  );
});

test("car QR generation and worker scan share one company entitlement", () => {
  assert.equal(isCarQrWorkflowEnabled({ workerCarScan: false }), false);
  assert.equal(isCarQrWorkflowEnabled({ customerCarQr: false }), false);
  assert.equal(isCarQrWorkflowEnabled({ workerCarScan: true }), true);
  assert.equal(isCarQrWorkflowEnabled(), true);
});

test("legacy plan records use the current company feature defaults", () => {
  const features = companyFeaturesWithDefaults({ bookings: false });
  assert.equal(features.bookings, false);
  assert.equal(features.customers, true);
  assert.equal(features.userManagement, false);
});

test("company support ticket endpoints are available to company Admins only", () => {
  assert.equal(isCompanySelfServiceEndpoint("GET", "/api/v1/companies/me"), true);
  assert.equal(
    isCompanySelfServiceEndpoint("GET", "/api/v1/companies/me/features"),
    true,
  );
  assert.equal(
    isSuperAdminOnlyRequest("GET", "/api/v1/companies/abc", undefined),
    true,
  );
  assert.equal(
    isSuperAdminOnlyRequest(
      "GET",
      "/api/v1/companies/me/features",
      undefined,
    ),
    false,
  );
  assert.equal(
    isCompanySupportRequestAdminEndpoint("POST", "/companies/support-requests"),
    true,
  );
  assert.equal(
    isCompanySupportRequestAdminEndpoint(
      "GET",
      "/companies/support-requests/mine",
    ),
    true,
  );
  assert.equal(
    isCompanySupportRequestAdminEndpoint(
      "POST",
      "/companies/support-requests/mine/abc/close",
    ),
    true,
  );
  assert.equal(
    isCompanySupportRequestAdminEndpoint(
      "POST",
      "/companies/support-requests/mine/abc/reopen",
    ),
    true,
  );
  assert.equal(
    isSuperAdminOnlyRequest(
      "GET",
      "/api/v1/companies/support-requests",
      undefined,
    ),
    true,
  );
  assert.equal(
    isSuperAdminOnlyRequest(
      "POST",
      "/api/v1/companies/support-requests/abc/session",
      undefined,
    ),
    true,
  );
  assert.equal(
    isSuperAdminOnlyRequest(
      "GET",
      "/api/v1/auth/super-admin/sessions",
      undefined,
    ),
    true,
  );
  assert.equal(
    isSuperAdminOnlyRequest(
      "POST",
      "/api/v1/auth/super-admin/logout",
      undefined,
    ),
    true,
  );
});

test("support session allows reads across Admin pages and writes only on the granted page", () => {
  assert.equal(
    isSupportPageRequestAllowed("bookings", "VIEW", "GET", "/api/v1/bookings"),
    true,
  );
  assert.equal(
    isSupportPageRequestAllowed("bookings", "VIEW", "POST", "/api/v1/bookings"),
    false,
  );
  assert.equal(
    isSupportPageRequestAllowed(
      "bookings",
      "EDIT",
      "PATCH",
      "/api/v1/bookings/abc",
    ),
    true,
  );
  assert.equal(
    isSupportPageRequestAllowed(
      "bookings",
      "EDIT",
      "GET",
      "/api/v1/inventory/items",
    ),
    true,
  );
  assert.equal(
    isSupportPageRequestAllowed(
      "bookings",
      "EDIT",
      "POST",
      "/api/v1/inventory/items",
    ),
    false,
  );
  assert.equal(
    isSupportPageRequestAllowed(
      "bookings",
      "EDIT",
      "POST",
      "/api/v1/bookings",
    ),
    true,
  );
  assert.equal(
    isSupportPageRequestAllowed(
      "bookings",
      "VIEW",
      "POST",
      "/api/v1/bookings",
    ),
    false,
  );
  assert.equal(
    isSupportPageRequestAllowed(
      "bookings",
      "EDIT",
      "POST",
      "/api/v1/uploads/images",
    ),
    true,
  );
  assert.equal(
    isSupportPageRequestAllowed(
      "bookings",
      "VIEW",
      "POST",
      "/api/v1/uploads/images",
    ),
    false,
  );
  assert.equal(
    isSupportPageRequestAllowed(
      "bookings",
      "VIEW",
      "GET",
      "/api/v1/settings/me/access",
    ),
    true,
  );
});

test("support-mode permissions give all Admin pages view access and CRUD only to the granted page", () => {
  const permissions = supportModeAdminPermissions("bookings", true);
  assert.equal(permissions.dashboard.view, true);
  assert.equal(permissions.dashboard.manage, false);
  assert.equal(permissions.bookings.view, true);
  assert.equal(permissions.bookings.manage, true);
  assert.equal(permissions.inventory.view, true);
  assert.equal(permissions.inventory.manage, false);
});
