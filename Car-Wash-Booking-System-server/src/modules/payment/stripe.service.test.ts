import assert from "node:assert/strict";
import test from "node:test";
import { Types } from "mongoose";
import Booking from "../Booking/booking.model";
import Membership from "../Membership/membership.model";
import { NotificationService } from "../Notification/notification.service";
import { BookingCheckoutBatch } from "./bookingCheckoutBatch.model";
import { PaymentTransaction } from "./paymentTransaction.model";
import { StripePaymentService } from "./stripe.service";
import { WalletService } from "./wallet.service";

test("refund amount calculations support partial and final refunds", () => {
  assert.deepEqual(
    StripePaymentService.calculateRefundAmounts(100, 0, 25),
    {
      refundAmount: 25,
      newRefundedAmount: 25,
      fullyRefunded: false,
    },
  );
  assert.deepEqual(
    StripePaymentService.calculateRefundAmounts(100, 75),
    {
      refundAmount: 25,
      newRefundedAmount: 100,
      fullyRefunded: true,
    },
  );
  assert.throws(
    () => StripePaymentService.calculateRefundAmounts(100, 80, 21),
    /Refund amount must be greater than zero/,
  );
});

test("range checkout validation rejects empty, duplicate, and oversized booking sets", async () => {
  const bookingId = String(new Types.ObjectId());
  const customerId = String(new Types.ObjectId());
  await assert.rejects(
    StripePaymentService.createBookingsCheckout(customerId, []),
    /Invalid booking IDs for range checkout/,
  );
  await assert.rejects(
    StripePaymentService.createBookingsCheckout(customerId, [bookingId, bookingId]),
    /Invalid booking IDs for range checkout/,
  );
  await assert.rejects(
    StripePaymentService.createBookingsCheckout(
      customerId,
      Array.from({length: 32}, () => String(new Types.ObjectId())),
    ),
    /Invalid booking IDs for range checkout/,
  );
});

test("cash-pending memberships cannot start an online checkout", async (t) => {
  const customerId = new Types.ObjectId();
  const membership = {
    _id: new Types.ObjectId(),
    totalAmount: 1500,
    paymentMethod: "Cash",
  };
  t.mock.method(Membership, "findOne", async () => membership as never);

  await assert.rejects(
    StripePaymentService.createMembershipCheckout(
      String(customerId),
      String(membership._id),
    ),
    /awaiting Admin confirmation/i,
  );
});

test("a paid range checkout confirms every booking once", async (t) => {
  const batchId = new Types.ObjectId();
  const customerId = new Types.ObjectId();
  const bookingIds = [new Types.ObjectId(), new Types.ObjectId()];
  const bookings = bookingIds.map((bookingId, index) => ({
    _id: bookingId,
    customerId,
    amountPayable: (index + 1) * 25,
    status: "Scheduled",
    paymentStatus: "Pending",
    paymentReference: undefined,
  }));
  const transactions = bookings.map((booking, index) => ({
    _id: new Types.ObjectId(),
    bookingId: booking._id,
    bookingCheckoutBatchId: batchId,
    customerId,
    amount: (index + 1) * 25,
    status: "Pending",
    save: async function () {
      this.status = "Paid";
    },
  }));
  const batch = {
    _id: batchId,
    customerId,
    bookingIds,
    amount: 75,
    currency: "inr",
    checkoutMethod: "Stripe",
    status: "Pending",
    save: async function () {},
  };
  let bookingUpdates = 0;
  let rewards = 0;
  let bookingNotifications = 0;

  t.mock.method(BookingCheckoutBatch, "findOne", async () => batch as never);
  t.mock.method(PaymentTransaction, "find", () => ({
    select: async () => transactions,
  }) as never);
  t.mock.method(Booking, "find", async () => bookings as never);
  t.mock.method(
    Booking,
    "findOneAndUpdate",
    async (filter: { _id: Types.ObjectId }, update: Record<string, unknown>) => {
      bookingUpdates += 1;
      const booking = bookings.find(
        candidate => String(candidate._id) === String(filter._id),
      );
      if (!booking) return null;
      Object.assign(booking, (update.$set as Record<string, unknown>) ?? {});
      return booking;
    },
  );
  t.mock.method(WalletService, "applyPaymentRewards", async () => {
    rewards += 1;
  });
  t.mock.method(NotificationService, "sendCustomerPaymentEmail", async () => {});
  t.mock.method(NotificationService, "notifyBookingEvent", async () => {
    bookingNotifications += 1;
  });

  const session = {
    id: "cs_test_range",
    payment_status: "paid",
    currency: "inr",
    amount_total: 7500,
    payment_intent: "pi_test_range",
    metadata: {
      bookingCheckoutBatchId: String(batchId),
      customerId: String(customerId),
    },
  };
  await StripePaymentService.applyPaidCheckoutSession(session as never);
  await StripePaymentService.applyPaidCheckoutSession(session as never);

  assert.equal(batch.status, "Paid");
  assert.equal(bookingUpdates, 2);
  assert.equal(rewards, 2);
  assert.equal(bookingNotifications, 2);
  assert.ok(bookings.every(booking => booking.paymentReference === session.id));
});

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
    "sendCustomerPaymentEmail",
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

test("replayed Stripe checkout events do not reapply a refunded wallet recharge", async (t) => {
  const { transaction, session } = createRechargeFixture();
  transaction.status = "Refunded";
  let credits = 0;
  const wallet = { balance: 0 };
  t.mock.method(
    PaymentTransaction,
    "findOne",
    async () => transaction as never,
  );
  t.mock.method(WalletService, "getWallet", async () => wallet as never);
  t.mock.method(WalletService, "applyWalletRechargePayment", async () => {
    credits += 1;
  });

  const result = await StripePaymentService.applyPaidCheckoutSession(
    session as never,
  );

  assert.equal(result, wallet);
  assert.equal(credits, 0);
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
    BookingCheckoutBatch,
    "findOne",
    async () => null,
  );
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
    "sendCustomerPaymentEmail",
    async () => {
      notifications += 1;
    },
  );

  await StripePaymentService.handleStripeWebhookEvent(event as never);
  await StripePaymentService.handleStripeWebhookEvent(event as never);

  assert.equal(walletRefunds, 1);
  assert.equal(notifications, 1);
});

test("Stripe partial refund webhooks reconcile the cumulative refunded amount", async (t) => {
  const transaction = {
    _id: new Types.ObjectId(),
    customerId: new Types.ObjectId(),
    amount: 100,
    provider: "Stripe",
    purpose: "Booking",
    status: "Paid",
    refundedAmount: 0,
    refundRequestStatus: "Pending",
  };
  const event = {
    type: "charge.refunded",
    data: {
      object: {
        id: "ch_test_partial",
        payment_intent: "pi_test_partial",
        amount: 10000,
        amount_refunded: 2500,
      },
    },
  };
  let updateFilter: Record<string, unknown> | undefined;
  let update: Record<string, unknown> | undefined;
  t.mock.method(
    BookingCheckoutBatch,
    "findOne",
    async () => null,
  );
  t.mock.method(
    PaymentTransaction,
    "findOne",
    async () => transaction as never,
  );
  t.mock.method(
    PaymentTransaction,
    "findOneAndUpdate",
    async (filter: Record<string, unknown>, payload: Record<string, unknown>) => {
      updateFilter = filter;
      update = payload;
      return {
        ...transaction,
        status: "Paid",
        refundedAmount: 25,
      } as never;
    },
  );
  t.mock.method(NotificationService, "sendCustomerPaymentEmail", async () => {});

  await StripePaymentService.handleStripeWebhookEvent(event as never);

  assert.equal(updateFilter?.status, "Paid");
  assert.equal(
    (update?.$set as Record<string, unknown>).refundedAmount,
    25,
  );
  const historyEntry = (
    update?.$push as { refundHistory: Record<string, unknown> }
  ).refundHistory;
  assert.equal(historyEntry.amount, 25);
  assert.equal(historyEntry.reference, "ch_test_partial");
  assert.equal(historyEntry.reason, "Refund recorded through Stripe");
  assert.ok(historyEntry.createdAt instanceof Date);
});

test("customer refund requests stay pending without changing the paid transaction", async (t) => {
  const { customerId } = createRechargeFixture();
  const transactionId = new Types.ObjectId();
  const transaction = {
    _id: transactionId,
    customerId,
    amount: 500,
    purpose: "Booking",
    status: "Paid",
  };
  let updateCalls = 0;
  t.mock.method(PaymentTransaction, "findOne", async () => transaction as never);
  t.mock.method(
    PaymentTransaction,
    "findOneAndUpdate",
    async () => {
      updateCalls += 1;
      return {
        ...transaction,
        refundRequestStatus: "Pending",
        refundRequestReason: "Service not delivered",
      } as never;
    },
  );

  const result = await StripePaymentService.requestPaymentRefund(
    String(customerId),
    String(transactionId),
    "  Service not delivered  ",
  );

  assert.equal(result.status, "Paid");
  assert.equal(result.refundRequestStatus, "Pending");
  assert.equal(result.refundRequestReason, "Service not delivered");
  assert.equal(updateCalls, 1);
});

test("a customer cannot request a refund for another customer's transaction", async (t) => {
  t.mock.method(PaymentTransaction, "findOne", async () => null);

  await assert.rejects(
    StripePaymentService.requestPaymentRefund(
      String(new Types.ObjectId()),
      String(new Types.ObjectId()),
      "Service not delivered",
    ),
    /Payment transaction not found/,
  );
});

test("an administrator can reject a pending refund request with a recorded reason", async (t) => {
  const adminId = new Types.ObjectId();
  const transactionId = new Types.ObjectId();
  const customerId = new Types.ObjectId();
  t.mock.method(
    PaymentTransaction,
    "findOneAndUpdate",
    async () =>
      ({
        _id: transactionId,
        customerId,
        status: "Paid",
        refundRequestStatus: "Rejected",
        refundRequestDecisionReason: "Service was already completed",
      }) as never,
  );
  let customerNotifications = 0;
  t.mock.method(
    NotificationService,
    "sendCustomerPaymentEmail",
    async () => {
      customerNotifications += 1;
    },
  );

  const result = await StripePaymentService.rejectPaymentRefundRequest(
    String(adminId),
    String(transactionId),
    "Service was already completed",
  );

  assert.equal(result.refundRequestStatus, "Rejected");
  assert.equal(
    result.refundRequestDecisionReason,
    "Service was already completed",
  );
  assert.equal(customerNotifications, 1);
});

test("cash settlement decisions are audited with the administrator and reference", async (t) => {
  const adminId = new Types.ObjectId();
  const bookingId = new Types.ObjectId();
  const booking = {
    _id: bookingId,
    paymentType: "Individual",
    paymentMethod: "Cash",
    paymentStatus: "Paid",
    cashCollectionStatus: "Received",
    isDeleted: false,
  };
  let updatePayload: Record<string, unknown> | undefined;
  t.mock.method(Booking, "findOne", async () => booking as never);
  t.mock.method(
    Booking,
    "findOneAndUpdate",
    async (_filter: unknown, update: Record<string, unknown>) => {
      updatePayload = update;
      return {
        ...booking,
        cashSettlementStatus: "Verified",
        cashSettlementNote: "Matched to the daily handover",
      } as never;
    },
  );

  const result = await StripePaymentService.reconcileCashSettlement(
    String(adminId),
    String(bookingId),
    "Verified",
    "  Matched to the daily handover  ",
    "  CASH-042  ",
  );

  assert.equal(result.cashSettlementStatus, "Verified");
  assert.equal(result.cashSettlementNote, "Matched to the daily handover");
  assert.deepEqual(
    (updatePayload?.$push as { cashSettlementHistory: Record<string, unknown> })
      .cashSettlementHistory,
    {
      status: "Verified",
      actorId: adminId,
      note: "Matched to the daily handover",
      reference: "CASH-042",
      createdAt: (updatePayload?.$set as { cashSettlementUpdatedAt: Date })
        .cashSettlementUpdatedAt,
    },
  );
});

test("cash settlement cannot be verified before received cash is recorded as paid", async (t) => {
  const booking = {
    _id: new Types.ObjectId(),
    paymentType: "Individual",
    paymentMethod: "Cash",
    paymentStatus: "Pending",
    cashCollectionStatus: "NotReceived",
    isDeleted: false,
  };
  t.mock.method(Booking, "findOne", async () => booking as never);

  await assert.rejects(
    StripePaymentService.reconcileCashSettlement(
      String(new Types.ObjectId()),
      String(booking._id),
      "Verified",
      "Cash amount matched",
    ),
    /Only worker-reported cash that is recorded as paid can be verified/,
  );
});
