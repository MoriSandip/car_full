import assert from "node:assert/strict";
import test from "node:test";
import {
  createOfferValidationSchema,
  updateOfferValidationSchema,
} from "./offer.validation";

const activePeriod = {
  startDate: "2026-01-01T00:00:00.000Z",
  endDate: "2026-12-31T23:59:59.999Z",
  title: "Seasonal promotion",
  status: "Active",
};

test("advertisements can be created without plan or discount fields", () => {
  const result = createOfferValidationSchema.safeParse({
    body: {
      ...activePeriod,
      kind: "Advertisement",
      description: "Seasonal service announcement",
      imageUrl: "https://example.test/promotion.jpg",
    },
  });

  assert.equal(result.success, true);
});

test("discount offers still require a plan and discount", () => {
  const result = createOfferValidationSchema.safeParse({
    body: {
      ...activePeriod,
      kind: "Offer",
    },
  });

  assert.equal(result.success, false);
});

test("partial offer updates remain valid", () => {
  const result = updateOfferValidationSchema.safeParse({
    params: {id: "507f1f77bcf86cd799439011"},
    body: {title: "Updated promotion title"},
  });

  assert.equal(result.success, true);
});
