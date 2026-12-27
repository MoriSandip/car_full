import { baseApi } from "@/redux/api/baseApi";

export type BookingStatus =
  "Pending" | "Confirmed" | "InProgress" | "Completed" | "Cancelled";

export type BookingReference =
  | string
  | {
      _id?: string;
      id?: string;
      city?: string;
      state?: string;
      pincode?: string;
      latitude?: number | null;
      longitude?: number | null;
      flatNumber?: string;
      block?: string;
      registrationNumber?: string;
      make?: string;
      model?: string;
      imageUrl?: string;
      email?: string;
      phone?: string;
      name?: string;
      address?: string;
      status?: string;
      color?: string;
      carType?: string;
      parkingSlot?: string;
    };

export type FreeTrialSocietyOption = {
  societyId: string;
  societyName: string;
  trialAvailable: boolean;
  unavailableReason?: string;
  travelFee: number | null;
  trialWashService: {
    _id: string;
    name: string;
    durationMinutes: number;
    requiresWater?: boolean;
  } | null;
  cars: Array<{
    _id: string;
    flatId: string;
    registrationNumber: string;
    make?: string;
    model?: string;
    eligible: boolean;
    unavailableReason?: string;
  }>;
};

export type BookingNew = {
  _id: string;
  societyId: BookingReference;
  flatId: BookingReference;
  carId: BookingReference;
  customerId?: BookingReference;
  workerId?: BookingReference;
  serviceId?: BookingReference;
  complimentaryServiceId?: BookingReference;
  membershipId?: BookingReference;
  bookingDate: string;
  startDate?: string;
  endDate?: string;
  bookingTime: string;
  schedulingPreference?: "Any" | "Window" | "Fixed";
  preferredTimeStart?: string;
  preferredTimeEnd?: string;
  scheduleOffer?: {
    originalBookingDate: string;
    originalBookingTime: string;
    proposedBookingDate: string;
    proposedBookingTime: string;
    reason: string;
    expiresAt: string;
    status: "Pending" | "Accepting" | "Accepted" | "Declined" | "Expired";
  };
  paymentType: "Membership" | "Individual";
  bookingKind?: "Standard" | "Complimentary" | "Trial";
  trialTravelFeeSnapshot?: number;
  trialReviewStatus?: "Pending" | "RetryAllowed" | "Consumed";
  trialReviewNote?: string;
  serviceNameSnapshot: string;
  servicePriceSnapshot: number;
  amountPayable: number;
  serviceRecoveryHistory?: {
    originalBookingDate: string;
    originalBookingTime: string;
    recoveryBookingDate: string;
    recoveryBookingTime: string;
    reason: string;
    grantedBy: string;
    grantedAt: string;
    membershipExtendedUntil?: string | null;
  }[];
  paymentStatus: "Pending" | "Paid" | "Failed" | "Refunded";
  paymentMethod?: "Stripe" | "Cash" | "UPI" | "Wallet";
  cashCollectionStatus?: "NotRecorded" | "Received" | "NotReceived";
  cashCollectionUpdatedAt?: string;
  status: BookingStatus;
  customerAttendanceStatus?:
    | "Pending"
    | "Present"
    | "NoShowReported"
    | "NoShowConfirmed";
  customerNoShowReportedAt?: string | null;
  customerNoShowReviewNote?: string;
  remarks?: string;
  workerEtaAt?: string | null;
  workerEtaUpdatedAt?: string | null;
  workStatus?: "NotStarted" | "Working" | "Paused" | "Completed";
  currentWorkStartedAt?: string | null;
  workCompletedAt?: string | null;
  totalWorkingSeconds?: number;
  workSessions?: {
    startedAt: string;
    endedAt?: string | null;
    durationSeconds?: number;
  }[];
  beforePhoto?: string;
  afterPhoto?: string;
  cleaningChecklist?: {
    exteriorWash: boolean;
    interiorCleaning: boolean;
    dashboard: boolean;
    tyreDressing: boolean;
    vacuumCleaning: boolean;
  };
  workerNotes?: string;
  customerRating?: number;
  customerReview?: string;
  customerSatisfactionStatus?: "Pending" | "Satisfied" | "NeedsFollowUp";
  customerSatisfactionNote?: string;
  customerSatisfactionAt?: string | null;
};

export type MonthlyBookingReminder = {
  _id: string;
  sourceBookingId: string;
  serviceNameSnapshot: string;
  bookingTime: string;
  nextOccurrenceDate: string;
  nextReminderAt: string;
  endDate: string;
  status: "Active" | "Cancelled" | "Completed";
};

export type BookingPayload = {
  societyId: string;
  flatId: string;
  carId: string;
  serviceId: string;
  slotId?: string;
  membershipId?: string;
  bookingDate: string;
  startDate?: string;
  endDate?: string;
  bookingTime?: string;
  schedulingPreference?: "Any" | "Window" | "Fixed";
  preferredTimeStart?: string;
  preferredTimeEnd?: string;
  paymentType: "Membership" | "Individual";
  paymentMethod?: "Stripe" | "Cash" | "UPI";
  remarks?: string;
};

export type BookingBatchResult = {
  created: BookingNew[];
  failures: { bookingDate: string; message: string }[];
};

export type CustomerAvailableSlot = {
  _id: string;
  date: string;
  startTime: string;
  endTime: string;
  isBooked: "available" | "booked" | "canceled";
  isVirtual?: boolean;
};

export type BookingStats = {
  total?: number;
  pending?: number;
  confirmed?: number;
  inProgress?: number;
  completed?: number;
  cancelled?: number;
  individualPaidRevenue?: number;
  dailyBookings?: {
    date: string;
    bookings: number;
  }[];
};

type ListResponse = {
  data: BookingNew[];
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPage: number;
    summary?: {
      total?: number;
      active?: number;
      completed?: number;
    };
  };
};

type BookingListApiResponse = {
  data: ListResponse;
  meta?: ListResponse["meta"];
};

export const bookingNewApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getCustomerAvailableSlots: builder.query<
      { data: CustomerAvailableSlot[] },
      { societyId: string; serviceId: string; from: string; to: string }
    >({
      query: (params) => ({
        url: "/bookings/availability",
        method: "GET",
        params,
      }),
      providesTags: ["Slot"],
    }),

    getFreeTrialOptions: builder.query<
      { data: FreeTrialSocietyOption[] },
      void
    >({
      query: () => ({ url: "/bookings/trials/options", method: "GET" }),
      providesTags: ["BookingNew", "society"],
    }),

    getFreeTrialStatus: builder.query<
      { data: { trialUsed: boolean } },
      void
    >({
      query: () => ({ url: "/bookings/trials/status", method: "GET" }),
      providesTags: ["BookingNew"],
    }),

    getFreeTrialAvailability: builder.query<
      { data: CustomerAvailableSlot[] },
      { carId: string; date: string }
    >({
      query: ({ carId, date }) => ({
        url: "/bookings/trials/availability",
        method: "GET",
        params: { carId, date },
      }),
      providesTags: ["Slot"],
    }),

    createFreeTrialBooking: builder.mutation<
      { data: BookingNew },
      { carId: string; bookingDate: string; bookingTime: string }
    >({
      query: (body) => ({
        url: "/bookings/trials",
        method: "POST",
        body,
      }),
      invalidatesTags: ["BookingNew", "Booking", "Slot"],
    }),

    reviewTrialEligibility: builder.mutation<
      { data: BookingNew },
      {
        id: string;
        body: { decision: "allowRetry" | "consume"; note: string };
      }
    >({
      query: ({ id, body }) => ({
        url: `/bookings/${id}/trial-review`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["BookingNew", "Booking"],
    }),

    getMonthlyBookingReminders: builder.query<
      { data: MonthlyBookingReminder[] },
      void
    >({
      query: () => ({ url: "/bookings/recurring-reminders/mine" }),
      providesTags: ["BookingNew"],
    }),

    createMonthlyBookingReminder: builder.mutation<
      { data: MonthlyBookingReminder },
      { bookingId: string; endDate: string }
    >({
      query: (body) => ({
        url: "/bookings/recurring-reminders",
        method: "POST",
        body,
      }),
      invalidatesTags: ["BookingNew"],
    }),

    cancelMonthlyBookingReminder: builder.mutation<
      { data: MonthlyBookingReminder },
      string
    >({
      query: (id) => ({
        url: `/bookings/recurring-reminders/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["BookingNew"],
    }),

    getBookings: builder.query<
      BookingListApiResponse,
      {
        searchTerm?: string;
        page?: number;
        limit?: number;
        status?: string;
        paymentType?: string;
        bookingKind?: string;
        societyId?: string;
        from?: string;
        to?: string;
        toExclusive?: string;
        sortBy?: string;
        sortOrder?: "asc" | "desc";
      } | void
    >({
      query: (params) => ({
        url: "/bookings",
        method: "GET",
        params: params || {},
      }),
      providesTags: ["BookingNew"],
    }),

    getMyScheduleOffers: builder.query<
      { data: BookingNew[] },
      void
    >({
      query: () => ({
        url: "/bookings/schedule-offers/mine",
        method: "GET",
      }),
      providesTags: ["BookingNew"],
    }),

    getBookingStats: builder.query<{ data: BookingStats }, void>({
      query: () => ({
        url: "/bookings/stats",
        method: "GET",
      }),
      providesTags: ["BookingNew"],
    }),

    createBooking: builder.mutation<{ data: BookingNew }, BookingPayload>({
      query: (body) => ({
        url: "/bookings",
        method: "POST",
        body,
      }),
      invalidatesTags: ["BookingNew", "Slot"],
    }),

    createBookingsBatch: builder.mutation<
      { data: BookingBatchResult },
      { bookings: BookingPayload[] }
    >({
      query: (body) => ({
        url: "/bookings/batch",
        method: "POST",
        body,
      }),
      invalidatesTags: ["BookingNew", "Slot"],
    }),

    createComplimentaryBooking: builder.mutation<
      { data: BookingNew },
      {
        membershipId: string;
        complimentaryServiceId: string;
        bookingDate: string;
        bookingTime: string;
        remarks?: string;
      }
    >({
      query: (body) => ({
        url: "/bookings/complimentary",
        method: "POST",
        body,
      }),
      invalidatesTags: ["BookingNew", "Booking", "membership"],
    }),

    grantMembershipWashRecovery: builder.mutation<
      { data: BookingNew },
      {
        id: string;
        body: { bookingDate: string; bookingTime: string; reason: string };
      }
    >({
      query: ({ id, body }) => ({
        url: `/bookings/${id}/make-up`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["BookingNew", "Booking", "membership"],
    }),

    updateBooking: builder.mutation<
      { data: BookingNew },
      {
        id: string;
        body: Partial<
          Pick<BookingNew, "bookingDate" | "bookingTime" | "remarks"> & {
            slotId?: string;
          }
        >;
      }
    >({
      query: ({ id, body }) => ({
        url: `/bookings/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["BookingNew", "Slot"],
    }),
    respondToBookingScheduleOffer: builder.mutation<
      { data: BookingNew },
      { id: string; decision: "accept" | "decline" }
    >({
      query: ({ id, decision }) => ({
        url: `/bookings/${id}/schedule-offer/response`,
        method: "PATCH",
        body: { decision },
      }),
      invalidatesTags: ["BookingNew", "Booking"],
    }),

    submitBookingReview: builder.mutation<
      { data: BookingNew },
      { id: string; rating: number; review?: string }
    >({
      query: ({ id, ...body }) => ({
        url: `/bookings/${id}/review`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["BookingNew"],
    }),
    requestBookingCompletionCode: builder.mutation<
      { data: { code: string; expiresAt: string } },
      string
    >({
      query: (id) => ({
        url: `/bookings/${id}/completion-code`,
        method: "POST",
        body: {},
      }),
    }),
    submitBookingSatisfaction: builder.mutation<
      { data: BookingNew },
      { id: string; status: "Satisfied" | "NeedsFollowUp"; note?: string }
    >({
      query: ({ id, ...body }) => ({
        url: `/bookings/${id}/satisfaction`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["BookingNew"],
    }),

    changeBookingStatus: builder.mutation<
      { data: BookingNew },
      {
        id: string;
        body: {
          status: BookingStatus;
          paymentStatus?: BookingNew["paymentStatus"];
          remarks?: string;
        };
      }
    >({
      query: ({ id, body }) => ({
        url: `/bookings/${id}/status`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["BookingNew"],
    }),
    reviewCustomerNoShow: builder.mutation<
      { data: BookingNew },
      { id: string; body: { decision: "confirm" | "clear"; note: string } }
    >({
      query: ({ id, body }) => ({
        url: `/bookings/${id}/customer-no-show-review`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["BookingNew"],
    }),

    startStripeBookingCheckout: builder.mutation<
      { data: { url: string | null; sessionId: string; alreadyPaid?: boolean } },
      { bookingId: string }
    >({
      query: (body) => ({
        url: "/payment/stripe/booking-checkout",
        method: "POST",
        body,
      }),
    }),

    startStripeBookingsCheckout: builder.mutation<
      { data: { url: string | null; sessionId: string; alreadyPaid?: boolean } },
      { bookingIds: string[] }
    >({
      query: (body) => ({
        url: "/payment/stripe/bookings-checkout",
        method: "POST",
        body,
      }),
    }),

    confirmStripeBookingPayment: builder.mutation<
      { data: BookingNew },
      { sessionId: string }
    >({
      query: (body) => ({
        url: "/payment/stripe/confirm",
        method: "POST",
        body,
      }),
      invalidatesTags: ["BookingNew"],
    }),

    recordOfflineBookingPayment: builder.mutation<
      { data: BookingNew },
      {
        bookingId: string;
        body: { method: "Cash" | "UPI"; reference?: string };
      }
    >({
      query: ({ bookingId, body }) => ({
        url: `/payment/bookings/${bookingId}/offline`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["BookingNew", "Booking"],
    }),

    deleteBooking: builder.mutation<{ data: BookingNew }, string>({
      query: (id) => ({
        url: `/bookings/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: ["BookingNew"],
    }),
  }),
  overrideExisting: false,
});

export const {
  useGetCustomerAvailableSlotsQuery,
  useGetMonthlyBookingRemindersQuery,
  useGetFreeTrialOptionsQuery,
  useGetFreeTrialStatusQuery,
  useGetFreeTrialAvailabilityQuery,
  useCreateFreeTrialBookingMutation,
  useCreateMonthlyBookingReminderMutation,
  useCancelMonthlyBookingReminderMutation,
  useGetBookingsQuery,
  useGetMyScheduleOffersQuery,
  useLazyGetBookingsQuery,
  useGetBookingStatsQuery,
  useCreateBookingMutation,
  useCreateBookingsBatchMutation,
  useCreateComplimentaryBookingMutation,
  useGrantMembershipWashRecoveryMutation,
  useUpdateBookingMutation,
  useRespondToBookingScheduleOfferMutation,
  useSubmitBookingReviewMutation,
  useRequestBookingCompletionCodeMutation,
  useSubmitBookingSatisfactionMutation,
  useChangeBookingStatusMutation,
  useReviewCustomerNoShowMutation,
  useReviewTrialEligibilityMutation,
  useStartStripeBookingCheckoutMutation,
  useStartStripeBookingsCheckoutMutation,
  useConfirmStripeBookingPaymentMutation,
  useRecordOfflineBookingPaymentMutation,
  useDeleteBookingMutation,
} = bookingNewApi;
