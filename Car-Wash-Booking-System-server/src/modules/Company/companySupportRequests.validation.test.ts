import assert from "node:assert/strict";
import test from "node:test";
import { CompanyValidation } from "./company.validation";

test("company support request list queries accept allowlisted sorting only", () => {
  assert.equal(
    CompanyValidation.supportRequestListSchema.safeParse({
      query: {
        page: 1,
        limit: 25,
        sortBy: "requestedPage",
        sortOrder: "asc",
      },
    }).success,
    true,
  );
  assert.equal(
    CompanyValidation.supportRequestListSchema.safeParse({
      query: { page: 1, limit: 25, sortBy: "password" },
    }).success,
    false,
  );
  assert.equal(
    CompanyValidation.mySupportRequestListSchema.safeParse({
      query: {
        page: 1,
        limit: 25,
        sortBy: "createdAt",
        sortOrder: "desc",
      },
    }).success,
    true,
  );
});
