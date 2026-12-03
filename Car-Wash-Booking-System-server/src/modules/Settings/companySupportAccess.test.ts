import assert from "node:assert/strict";
import test from "node:test";
import {
  isCompanySupportRequestAdminEndpoint,
  isSuperAdminOnlyRequest,
  isSupportPageRequestAllowed,
} from "./settings.constants";

test("company support ticket endpoints are available to company Admins only", () => {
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

test("support session API access is restricted to the granted page and access level", () => {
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
