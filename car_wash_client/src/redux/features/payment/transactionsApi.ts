import { baseApi } from "@/redux/api/baseApi";

export type PaymentTransaction = {
  _id: string;
  purpose?: "Booking" | "Membership" | "WalletRecharge";
  bookingId?: {
    _id: string;
    bookingDate: string;
    bookingTime: string;
    serviceNameSnapshot: string;
    status: string;
    paymentType?: string;
    paymentMethod?: string;
  };
  membershipId?: {
    _id: string;
    startDate: string;
    endDate: string;
    status: string;
    paymentStatus?: string;
    totalAmount?: number;
  };
  recordedByWorker?: { name?: string };
  customerId?: { name?: string; email?: string; phone?: string };
  amount: number;
  refundedAmount?: number;
  currency: string;
  provider: "Stripe" | "Cash" | "UPI" | "Wallet";
  status: "Pending" | "Paid" | "Failed" | "Refunded";
  reference?: string;
  refundReference?: string;
  refundReason?: string;
  refundRequestStatus?: "Pending" | "Approved" | "Rejected";
  refundRequestReason?: string;
  refundRequestDecisionReason?: string;
  createdAt: string;
  verifiedAt?: string;
  refundedAt?: string;
  refundHistory?: Array<{
    amount: number;
    reference: string;
    reason: string;
    createdAt: string;
  }>;
};

export type WalletTransaction = {
  _id: string;
  type: "Recharge" | "BookingPayment" | "ReferralReward" | "LoyaltyEarn" | "LoyaltyRedemption" | "Refund";
  balanceChange: number;
  pointsChange: number;
  balanceAfter: number;
  pointsAfter: number;
  description: string;
  bookingId?: {
    _id: string;
    bookingDate: string;
    bookingTime: string;
    serviceNameSnapshot: string;
  };
  createdAt: string;
};

export type CustomerWallet = {
  balance: number;
  loyaltyPoints: number;
  transactions: WalletTransaction[];
  meta: { page: number; limit: number; total: number; totalPages: number };
};

type TransactionList = {
  data: PaymentTransaction[];
  meta?: { page: number; limit: number; total: number; totalPages: number };
};

export type CustomerPaymentHistory = {
  data: PaymentTransaction[];
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    summary?: {
      paidAmount: number;
      refundedAmount: number;
      pendingAmount: number;
      cashPaidAmount: number;
      onlinePaidAmount: number;
    };
  };
};

export type CashCollectionBooking = {
  _id: string;
  bookingDate: string;
  bookingTime: string;
  amountPayable: number;
  paymentStatus: string;
  cashCollectionStatus?: "NotRecorded" | "Received" | "NotReceived";
  cashCollectionUpdatedAt?: string;
  cashCollectionReportedStatus?: "NotRecorded" | "Received" | "NotReceived";
  cashCollectionReportedAt?: string;
  cashCollectionReportedByWorker?: { name?: string; email?: string };
  cashSettlementStatus?: "Verified" | "Disputed";
  cashSettlementUpdatedAt?: string;
  cashSettlementUpdatedBy?: { name?: string; email?: string };
  cashSettlementReference?: string;
  cashSettlementNote?: string;
  cashSettlementHistory?: Array<{
    status: "Verified" | "Disputed";
    note: string;
    reference?: string;
    createdAt: string;
  }>;
  serviceNameSnapshot: string;
  customerId?: { name?: string; email?: string; phone?: string };
  workerId?: { name?: string; email?: string };
  cashCollectionUpdatedByWorker?: { name?: string; email?: string };
  cashCollectionUpdatedByAdmin?: { name?: string; email?: string };
  carId?: {
    registrationNumber?: string;
    carNumber?: string;
    plateNumber?: string;
  };
};

export type CashCollectionList = {
  data: CashCollectionBooking[];
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    summary?: {
      collectedAmount: number;
      outstandingAmount: number;
      receivedCount: number;
      notReceivedCount: number;
      verifiedSettlementCount: number;
      disputedSettlementCount: number;
    };
  };
};

const recordOf = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object"
    ? value as Record<string, unknown>
    : {};

export const transactionsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getMyWallet: builder.query<
      CustomerWallet,
      { page?: number; limit?: number } | void
    >({
      query: (params) => ({ url: "/payment/wallet", params: params || {} }),
      transformResponse: (response: unknown): CustomerWallet =>
        recordOf(response).data as CustomerWallet,
      providesTags: ["Wallet"],
    }),
    createWalletRechargeCheckout: builder.mutation<
      { url: string | null; sessionId: string; alreadyPaid?: boolean },
      { amount: number }
    >({
      query: (body) => ({
        url: "/payment/wallet/recharge-checkout",
        method: "POST",
        body,
      }),
      transformResponse: (response: unknown) =>
        recordOf(recordOf(response).data) as { url: string; sessionId: string },
    }),
    redeemWalletLoyaltyPoints: builder.mutation<
      WalletTransaction,
      { points: number; requestId: string }
    >({
      query: (body) => ({
        url: "/payment/wallet/redeem-points",
        method: "POST",
        body,
      }),
      transformResponse: (response: unknown) =>
        recordOf(recordOf(response).data) as WalletTransaction,
      invalidatesTags: ["Wallet"],
    }),
    payBookingWithWallet: builder.mutation<
      unknown,
      { bookingId: string }
    >({
      query: (body) => ({
        url: "/payment/wallet/pay-booking",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Wallet", "PaymentTransactions", "BookingNew"],
    }),
    getPaymentTransactions: builder.query<
      TransactionList,
      {
        page?: number;
        limit?: number;
        status?: string;
        provider?: string;
        sortBy?: string;
        sortOrder?: "asc" | "desc";
      } | void
    >({
      query: (params) => ({ url: "/payment/transactions", params: params || {} }),
      transformResponse: (response: unknown): TransactionList => {
        const record = recordOf(response);
        return {
          data: Array.isArray(record.data)
            ? record.data as PaymentTransaction[]
            : [],
          meta: record.meta as TransactionList["meta"],
        };
      },
      providesTags: ["PaymentTransactions"],
    }),
    getMyPaymentTransactions: builder.query<
      CustomerPaymentHistory,
      {
        page?: number;
        limit?: number;
        status?: string;
        provider?: string;
        from?: string;
        to?: string;
        sortBy?: string;
        sortOrder?: "asc" | "desc";
      } | void
    >({
      query: (params) => ({
        url: "/payment/my-transactions",
        params: params || {},
      }),
      transformResponse: (response: unknown): CustomerPaymentHistory => {
        const record = recordOf(response);
        return {
          data: Array.isArray(record.data)
            ? record.data as PaymentTransaction[]
            : [],
          meta: record.meta as CustomerPaymentHistory["meta"],
        };
      },
      providesTags: ["PaymentTransactions"],
    }),
    getCashCollections: builder.query<
      CashCollectionList,
      {
        page?: number;
        limit?: number;
        status?: string;
        from?: string;
        to?: string;
        sortBy?: string;
        sortOrder?: "asc" | "desc";
      } | void
    >({
      query: (params) => ({
        url: "/payment/cash-collections",
        params: params || {},
      }),
      transformResponse: (response: unknown): CashCollectionList => {
        const record = recordOf(response);
        return {
          data: Array.isArray(record.data)
            ? record.data as CashCollectionBooking[]
            : [],
          meta: record.meta as CashCollectionList["meta"],
        };
      },
      providesTags: ["PaymentTransactions"],
    }),
    createCashReceiptLink: builder.mutation<
      { url: string; expiresInSeconds: number },
      string
    >({
      query: (bookingId) => ({
        url: `/payment/bookings/${bookingId}/receipt-link`,
        method: "POST",
      }),
      transformResponse: (response: unknown) =>
        recordOf(recordOf(response).data) as { url: string; expiresInSeconds: number },
    }),
    refundPaymentTransaction: builder.mutation<
      PaymentTransaction,
      {
        transactionId: string;
        reason: string;
        refundReference?: string;
        amount?: number;
      }
    >({
      query: ({ transactionId, ...body }) => ({
        url: `/payment/transactions/${transactionId}/refund`,
        method: "POST",
        body,
      }),
      transformResponse: (response: unknown): PaymentTransaction =>
        recordOf(response).data as PaymentTransaction,
      invalidatesTags: ["PaymentTransactions", "BookingNew", "membership"],
    }),
    requestPaymentRefund: builder.mutation<
      PaymentTransaction,
      { transactionId: string; reason: string }
    >({
      query: ({ transactionId, ...body }) => ({
        url: `/payment/transactions/${transactionId}/refund-request`,
        method: "POST",
        body,
      }),
      transformResponse: (response: unknown): PaymentTransaction =>
        recordOf(response).data as PaymentTransaction,
      invalidatesTags: ["PaymentTransactions"],
    }),
    rejectPaymentRefundRequest: builder.mutation<
      PaymentTransaction,
      { transactionId: string; reason: string }
    >({
      query: ({ transactionId, ...body }) => ({
        url: `/payment/transactions/${transactionId}/refund-request/reject`,
        method: "POST",
        body,
      }),
      transformResponse: (response: unknown): PaymentTransaction =>
        recordOf(response).data as PaymentTransaction,
      invalidatesTags: ["PaymentTransactions"],
    }),
    recordOfflineMembershipPayment: builder.mutation<
      unknown,
      { membershipId: string; body: { method: "Cash" | "UPI"; reference?: string } }
    >({
      query: ({ membershipId, body }) => ({
        url: `/payment/memberships/${membershipId}/offline`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["PaymentTransactions", "membership"],
    }),
    recordOfflineBookingPayment: builder.mutation<
      unknown,
      { bookingId: string; body: { method: "Cash" | "UPI"; reference?: string } }
    >({
      query: ({ bookingId, body }) => ({
        url: `/payment/bookings/${bookingId}/offline`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["PaymentTransactions", "BookingNew"],
    }),
    reconcileCashSettlement: builder.mutation<
      CashCollectionBooking,
      {
        bookingId: string;
        body: {
          status: "Verified" | "Disputed";
          note: string;
          reference?: string;
        };
      }
    >({
      query: ({ bookingId, body }) => ({
        url: `/payment/bookings/${bookingId}/cash-settlement`,
        method: "POST",
        body,
      }),
      transformResponse: (response: unknown) =>
        recordOf(response).data as CashCollectionBooking,
      invalidatesTags: ["PaymentTransactions"],
    }),
  }),
});

export const {
  useGetMyWalletQuery,
  useCreateWalletRechargeCheckoutMutation,
  useRedeemWalletLoyaltyPointsMutation,
  usePayBookingWithWalletMutation,
  useGetPaymentTransactionsQuery,
  useGetMyPaymentTransactionsQuery,
  useGetCashCollectionsQuery,
  useCreateCashReceiptLinkMutation,
  useRefundPaymentTransactionMutation,
  useRequestPaymentRefundMutation,
  useRejectPaymentRefundRequestMutation,
  useRecordOfflineMembershipPaymentMutation,
  useRecordOfflineBookingPaymentMutation,
  useReconcileCashSettlementMutation,
} = transactionsApi;
