import assert from "node:assert/strict";
import test from "node:test";
import {
  adminUserRoleSchema,
  updateAdminAccountSchema,
} from "./settings.validation";

const id = "0123456789abcdef01234567";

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
