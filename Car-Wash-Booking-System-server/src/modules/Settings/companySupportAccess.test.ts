import assert from "node:assert/strict";
import test from "node:test";
import {
  isCompanySupportRequestAdminEndpoint,
  companyFeaturesForPath,
  isCompanySelfServiceEndpoint,
  isSuperAdminOnlyRequest,
  isSupportPageRequestAllowed,
  supportModeAdminPermissions,
} from "./settings.constants";
import {
  defaultCompanyFeatures,
  restrictCompanyFeaturesToPlan,
} from "../Company/saas.types";

test("company feature mapping covers shared customer, worker, and admin module routes", () => {
  assert.deepEqual(companyFeaturesForPath("/api/v1/cars/my"), ["societies"]);
  assert.deepEqual(companyFeaturesForPath("/api/v1/memberships/mine"), [
    "memberships",
  ]);
  assert.deepEqual(companyFeaturesForPath("/api/v1/workers/dashboard"), [
    "bookings",
    "workers",
  ]);
  assert.deepEqual(
    companyFeaturesForPath("/api/v1/workers/cash-transactions"),
    ["payments", "workers"],
  );
  assert.deepEqual(companyFeaturesForPath("/api/v1/workers/shifts"), [
    "bookings",
    "workers",
  ]);
  assert.deepEqual(companyFeaturesForPath("/api/v1/companies/reports"), [
    "reports",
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
