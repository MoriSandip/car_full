import assert from "node:assert/strict";
import test from "node:test";
import mongoose, { Types } from "mongoose";
import { PaymentTransaction } from "./paymentTransaction.model";
import {
  CustomerWallet,
  WalletTransaction,
} from "./wallet.model";
import { WalletService } from "./wallet.service";

test("replaying a paid wallet recharge credits the balance only once", async (t) => {
  const customerId = new Types.ObjectId();
  const paymentTransactionId = new Types.ObjectId();
  let balance = 0;
  let ledgerRecord: Record<string, unknown> | null = null;
  let ledgerCreates = 0;
  let paymentSaves = 0;
  const payment = {
    status: "Pending",
    save: async () => {
      paymentSaves += 1;
    },
  };
  const session = {
    withTransaction: async (callback: () => Promise<void>) => callback(),
    endSession: async () => undefined,
  };

  t.mock.method(mongoose, "startSession", async () => session as never);
  t.mock.method(
    PaymentTransaction,
    "findOne",
    (() => ({ session: async () => payment })) as never,
  );
  t.mock.method(
    WalletTransaction,
    "findOne",
    (() => ({ session: async () => ledgerRecord })) as never,
  );
  t.mock.method(
    CustomerWallet,
    "findOneAndUpdate",
    (async (_filter: unknown, update: unknown) => {
      const mutation = update as {
        $inc?: { balance: number; loyaltyPoints: number };
      };
      if (mutation.$inc) balance += mutation.$inc.balance;
      return { balance, loyaltyPoints: 0 } as never;
    }) as never,
  );
  t.mock.method(
    WalletTransaction,
    "create",
    (async (records: Array<Record<string, unknown>>) => {
      ledgerCreates += 1;
      ledgerRecord = records[0];
      return [ledgerRecord] as never;
    }) as never,
  );

  await WalletService.applyWalletRechargePayment(
    customerId,
    paymentTransactionId,
    500,
    "pi_recharge_test",
  );
  await WalletService.applyWalletRechargePayment(
    customerId,
    paymentTransactionId,
    500,
    "pi_recharge_test",
  );

  assert.equal(balance, 500);
  assert.equal(ledgerCreates, 1);
  assert.equal(paymentSaves, 1);
});

test("partial Stripe wallet recharge refunds debit only the refunded amount", async (t) => {
  const customerId = new Types.ObjectId();
  const paymentTransactionId = new Types.ObjectId();
  let balance = 300;
  let refundBalanceChange = 0;
  const payment = {
    customerId,
    amount: 500,
    status: "Paid",
    refundedAmount: 0,
    save: async () => undefined,
  };
  const session = {
    withTransaction: async (callback: () => Promise<void>) => callback(),
    endSession: async () => undefined,
  };

  t.mock.method(mongoose, "startSession", async () => session as never);
  t.mock.method(
    PaymentTransaction,
    "findOne",
    (() => ({ session: async () => payment })) as never,
  );
  t.mock.method(
    WalletTransaction,
    "findOne",
    (() => ({ session: async () => null })) as never,
  );
  t.mock.method(
    CustomerWallet,
    "findOneAndUpdate",
    (async (_filter: unknown, update: unknown) => {
      const mutation = update as {
        $inc?: { balance: number; loyaltyPoints: number };
      };
      if (mutation.$inc) balance += mutation.$inc.balance;
      return { balance, loyaltyPoints: 0 } as never;
    }) as never,
  );
  t.mock.method(
    WalletTransaction,
    "create",
    (async (records: Array<Record<string, unknown>>) => {
      refundBalanceChange = Number(records[0].balanceChange);
      return [records[0]] as never;
    }) as never,
  );

  const refund = await WalletService.applyWalletRechargeRefund(
    paymentTransactionId,
    125,
    125,
    "ch_partial_recharge",
  );

  assert.equal(balance, 175);
  assert.equal(payment.status, "Paid");
  assert.equal(payment.refundedAmount, 125);
  assert.equal(refund?.amount, 125);
  assert.equal(refundBalanceChange, -125);
});

test("replaying a wallet booking refund credits the wallet only once", async (t) => {
  const customerId = new Types.ObjectId();
  const paymentTransactionId = new Types.ObjectId();
  const bookingId = new Types.ObjectId();
  let balance = 0;
  let ledgerRecord: Record<string, unknown> | null = null;
  let ledgerCreates = 0;
  const payment = {
    provider: "Wallet",
    bookingId,
    customerId,
    amount: 250,
  };
  const session = {
    withTransaction: async (callback: () => Promise<void>) => callback(),
    endSession: async () => undefined,
  };

  t.mock.method(mongoose, "startSession", async () => session as never);
  t.mock.method(
    PaymentTransaction,
    "findById",
    (() => ({ session: async () => payment })) as never,
  );
  t.mock.method(
    WalletTransaction,
    "findOne",
    (() => ({ session: async () => ledgerRecord })) as never,
  );
  t.mock.method(
    CustomerWallet,
    "findOneAndUpdate",
    (async (_filter: unknown, update: unknown) => {
      const mutation = update as {
        $inc?: { balance: number; loyaltyPoints: number };
      };
      if (mutation.$inc) balance += mutation.$inc.balance;
      return { balance, loyaltyPoints: 0 } as never;
    }) as never,
  );
  t.mock.method(
    WalletTransaction,
    "create",
    (async (records: Array<Record<string, unknown>>) => {
      ledgerCreates += 1;
      ledgerRecord = records[0];
      return [ledgerRecord] as never;
    }) as never,
  );

  await WalletService.refundWalletPayment(paymentTransactionId);
  await WalletService.refundWalletPayment(paymentTransactionId);

  assert.equal(balance, 250);
  assert.equal(ledgerCreates, 1);
});

test("recharge refunds create wallet debt that later recharges repay", async (t) => {
  const customerId = new Types.ObjectId();
  const paymentTransactionId = new Types.ObjectId();
  const laterRechargeId = new Types.ObjectId();
  let balance = 150;
  let paymentSaves = 0;
  const ledgerByKey = new Map<string, Record<string, unknown>>();
  const payment = {
    _id: paymentTransactionId,
    customerId,
    amount: 500,
    status: "Paid",
    refundedAmount: 0,
    refundedAt: undefined as Date | undefined,
    refundReference: undefined as string | undefined,
    refundReason: undefined as string | undefined,
    save: async () => {
      paymentSaves += 1;
    },
  };
  const session = {
    withTransaction: async (callback: () => Promise<unknown>) => callback(),
    endSession: async () => undefined,
  };

  t.mock.method(mongoose, "startSession", async () => session as never);
  t.mock.method(
    PaymentTransaction,
    "findOne",
    (() => ({ session: async () => payment })) as never,
  );
  t.mock.method(
    WalletTransaction,
    "findOne",
    ((filter: { idempotencyKey: string }) => ({
      session: async () => ledgerByKey.get(filter.idempotencyKey) ?? null,
    })) as never,
  );
  t.mock.method(
    CustomerWallet,
    "findOneAndUpdate",
    (async (_filter: unknown, update: unknown) => {
      const mutation = update as {
        $inc?: { balance: number; loyaltyPoints: number };
      };
      if (mutation.$inc) balance += mutation.$inc.balance;
      return { balance, loyaltyPoints: 0 } as never;
    }) as never,
  );
  t.mock.method(
    WalletTransaction,
    "create",
    (async (records: Array<Record<string, unknown>>) => {
      const record = records[0];
      ledgerByKey.set(String(record.idempotencyKey), record);
      return [record] as never;
    }) as never,
  );

  const firstRefund = await WalletService.applyWalletRechargeRefund(
    paymentTransactionId,
    500,
    500,
    "ch_refund_test",
  );
  const duplicateRefund = await WalletService.applyWalletRechargeRefund(
    paymentTransactionId,
    500,
    500,
    "ch_refund_test",
  );
  await WalletService.creditWalletRecharge(
    customerId,
    laterRechargeId,
    400,
    session as never,
  );

  assert.deepEqual(firstRefund, {
    customerId,
    amount: 500,
    totalRefundedAmount: 500,
  });
  assert.equal(duplicateRefund, null);
  assert.equal(payment.status, "Refunded");
  assert.equal(paymentSaves, 1);
  assert.equal(balance, 50);
  assert.equal(ledgerByKey.size, 2);
  assert.equal(
    ledgerByKey.get(
      `wallet-recharge-refund:${paymentTransactionId}:50000`,
    )?.balanceAfter,
    -350,
  );
});

test("wallet history clamps and returns the requested pagination window", async (t) => {
  const customerId = new Types.ObjectId();
  let receivedFilter: unknown;
  let receivedSkip = 0;
  let receivedLimit = 0;
  const transactions = [{ type: "Recharge" }];
  const query = {
    populate: () => query,
    sort: () => query,
    skip: (value: number) => {
      receivedSkip = value;
      return query;
    },
    limit: (value: number) => {
      receivedLimit = value;
      return query;
    },
    lean: async () => transactions,
  };

  t.mock.method(
    CustomerWallet,
    "findOneAndUpdate",
    async () => ({ balance: 800, loyaltyPoints: 12 }) as never,
  );
  t.mock.method(
    WalletTransaction,
    "find",
    ((filter: unknown) => {
      receivedFilter = filter;
      return query;
    }) as never,
  );
  t.mock.method(WalletTransaction, "countDocuments", async () => 25);

  const result = await WalletService.getWallet(String(customerId), 2, 10);

  assert.deepEqual(receivedFilter, { customerId });
  assert.equal(receivedSkip, 10);
  assert.equal(receivedLimit, 10);
  assert.equal(result.balance, 800);
  assert.deepEqual(result.transactions, transactions);
  assert.deepEqual(result.meta, {
    page: 2,
    limit: 10,
    total: 25,
    totalPages: 3,
  });
});
