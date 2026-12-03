import assert from "node:assert/strict";
import test from "node:test";
import { supportsMongoTransactions } from "./mongoTransactionSupport";

test("Mongo replica sets and sharded clusters support transactions", () => {
  assert.equal(supportsMongoTransactions({ setName: "rs0" }), true);
  assert.equal(supportsMongoTransactions({ msg: "isdbgrid" }), true);
  assert.equal(supportsMongoTransactions({}), false);
  assert.equal(supportsMongoTransactions(null), false);
});
