import assert from "node:assert/strict";
import test from "node:test";
import { Types } from "mongoose";
import { NotificationService } from "../Notification/notification.service";
import { PaymentTransaction } from "./paymentTransaction.model";
import { StripePaymentService } from "./stripe.service";
import { WalletService } from "./wallet.service";

const createRechargeFixture = () => {
  const customerId = new Types.ObjectId();
  const paymentTransactionId = new Types.ObjectId();
  const transaction = {
    _id: paymentTransactionId,
    customerId,
    amount: 500,
    currency: "inr",
    purpose: "WalletRecharge",
    status: "Pending",
  };
  const session = {
    id: "cs_test_recharge",
    payment_status: "paid",
    currency: "inr",
    amount_total: 50000,
    payment_intent: "pi_test_recharge",
    metadata: {
      paymentTransactionId: String(paymentTransactionId),
      purpose: "WalletRecharge",
      customerId: String(customerId),
    },
  };
  return { customerId, transaction, session };
};

test("Stripe wallet recharge webhooks validate and safely replay paid sessions", async (t) => {
  const { transaction, session } = createRechargeFixture();
  let walletCredits = 0;
  let notifications = 0;
  let transactionLookups = 0;

  t.mock.method(
    PaymentTransaction,
    "findOne",
    async () => {
      transactionLookups += 1;
      if (transactionLookups > 1) transaction.status = "Paid";
      return transaction as never;
    },
  );
  t.mock.method(
    WalletService,
    "applyWalletRechargePayment",
    async () => {
      walletCredits += 1;
    },
  );
  t.mock.method(WalletService, "getWallet", async () => ({}) as never);
  t.mock.method(
    NotificationService,
    "sendCustomerNotification",
    async () => {
      notifications += 1;
    },
  );

  const event = {
    type: "checkout.session.completed",
    data: { object: session },
  };
  await StripePaymentService.handleStripeWebhookEvent(event as never);
  await StripePaymentService.handleStripeWebhookEvent(event as never);

  assert.equal(walletCredits, 2);
  assert.equal(notifications, 1);
});

test("Stripe wallet recharge webhooks reject mismatched amount, currency, or owner", async (t) => {
  const { transaction, customerId, session } = createRechargeFixture();
  let walletCredits = 0;
  t.mock.method(
    PaymentTransaction,
    "findOne",
    async () => transaction as never,
  );
  t.mock.method(WalletService, "applyWalletRechargePayment", async () => {
    walletCredits += 1;
  });

  const mismatches = [
    { ...session, amount_total: 49999 },
    { ...session, currency: "usd" },
    {
      ...session,
      metadata: { ...session.metadata, customerId: String(new Types.ObjectId()) },
    },
    {
      ...session,
      metadata: { ...session.metadata, customerId: undefined },
    },
  ];

  for (const mismatchedSession of mismatches) {
    await assert.rejects(
      StripePaymentService.applyPaidCheckoutSession(
        mismatchedSession as never,
      ),
      /does not match the wallet recharge amount or owner/,
    );
  }

  assert.equal(walletCredits, 0);
  assert.equal(String(transaction.customerId), String(customerId));
});

test("full Stripe wallet top-up refunds reverse the wallet credit once", async (t) => {
  const { customerId, transaction } = createRechargeFixture();
  transaction.status = "Paid";
  let walletRefunds = 0;
  let notifications = 0;
  const event = {
    type: "charge.refunded",
    data: {
      object: {
        id: "ch_test_refund",
        payment_intent: "pi_test_recharge",
        amount: 50000,
        amount_refunded: 50000,
      },
    },
  };

  t.mock.method(
    PaymentTransaction,
    "findOne",
    async () => transaction as never,
  );
  t.mock.method(
    WalletService,
    "applyWalletRechargeRefund",
    async () => {
      if (walletRefunds > 0) return null;
      walletRefunds += 1;
      transaction.status = "Refunded";
      return { customerId, amount: transaction.amount };
    },
  );
  t.mock.method(
    NotificationService,
    "sendCustomerNotification",
    async () => {
      notifications += 1;
    },
  );

  await StripePaymentService.handleStripeWebhookEvent(event as never);
  await StripePaymentService.handleStripeWebhookEvent(event as never);

  assert.equal(walletRefunds, 1);
  assert.equal(notifications, 1);
});
