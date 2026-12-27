import { baseApi } from "@/redux/api/baseApi";

export type TAssignmentWorker = {
  _id: string;
  name?: string;
  email?: string;
  phone?: string;
  mobileNumber?: string;
  status?: string;
  isExperienced?: boolean;
  isTrialWorker?: boolean;
  societyIds?: Array<string | { _id?: string }>;
};

export type TAssignmentWorkerAvailability = TAssignmentWorker & {
  isAvailable: boolean;
  availabilityStatus: string;
  tasks: {
    bookingId: string;
    bookingTime: string;
    serviceNameSnapshot: string;
    status: string;
  }[];
};

export type TAssignmentReference =
  | string
  | {
      _id?: string;
      name?: string;
      email?: string;
      phone?: string;
      societyName?: string;
      flatNumber?: string;
      flatNo?: string;
      flatName?: string;
      registrationNumber?: string;
      carNumber?: string;
      make?: string;
      brand?: string;
      model?: string;
    };

export type TAssignmentBooking = {
  _id: string;
  bookingDate: string;
  bookingTime: string;
  schedulingPreference?: "Any" | "Window" | "Fixed";
  preferredTimeStart?: string;
  preferredTimeEnd?: string;
  scheduleOffer?: {
    proposedBookingDate: string;
    proposedBookingTime: string;
    reason: string;
    expiresAt: string;
    status: "Pending" | "Accepting" | "Accepted" | "Declined" | "Expired";
  };
  serviceNameSnapshot: string;
  servicePriceSnapshot: number;
  amountPayable: number;
  paymentType: string;
  bookingKind?: "Standard" | "Complimentary" | "Trial";
  trialTravelFeeSnapshot?: number;
  trialReviewStatus?: "Pending" | "RetryAllowed" | "Consumed";
  trialReviewNote?: string;
  serviceRecoveryHistory?: { reason: string }[];
  paymentStatus: string;
  status: string;
  customerId?: TAssignmentReference;
  workerId?: TAssignmentWorker | string | null;
  membershipId?: string | {
    _id?: string;
    workerId?: TAssignmentWorker | string | null;
    startDate?: string;
    endDate?: string;
  };
  carId?: TAssignmentReference;
  flatId?: TAssignmentReference;
  societyId?: TAssignmentReference;
};

type TBookingListResponse = {
  data: TAssignmentBooking[];
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    totalPage?: number;
    summary?: {
      total?: number;
      assigned?: number;
      active?: number;
      completed?: number;
    };
    dailyCounts?: Record<string, number>;
  };
};

type TListEnvelope = {
  data?: unknown;
  result?: unknown;
  results?: unknown;
  meta?: TBookingListResponse["meta"];
};

type TAutoAssignmentResult = {
  scanned: number;
  assigned: number;
  unassigned: number;
};

const getArray = <T,>(response: unknown): T[] => {
  if (Array.isArray(response)) return response as T[];
  if (!response || typeof response !== "object") return [];

  const envelope = response as TListEnvelope;
  if (Array.isArray(envelope.data)) return envelope.data as T[];
  if (Array.isArray(envelope.result)) return envelope.result as T[];
  if (Array.isArray(envelope.results)) return envelope.results as T[];

  if (envelope.data && typeof envelope.data === "object") {
    const nested = envelope.data as TListEnvelope;
    if (Array.isArray(nested.data)) return nested.data as T[];
    if (Array.isArray(nested.result)) return nested.result as T[];
    if (Array.isArray(nested.results)) return nested.results as T[];
  }

  return [];
};

export const bookingAssignmentApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getBookingsForAssignment: builder.query<
      TBookingListResponse,
      {
        page?: number;
        limit?: number;
        searchTerm?: string;
        from?: string;
        toExclusive?: string;
        selectedDate?: string;
        status?: string;
        assigned?: "assigned" | "unassigned";
        bookingKind?: "Standard" | "Complimentary" | "Trial";
        sortBy?: string;
        sortOrder?: "asc" | "desc";
      }
    >({
      query: (params) => ({
        url: "/bookings",
        method: "GET",
        params,
      }),
      transformResponse: (response: unknown): TBookingListResponse => {
        const envelope = response as TListEnvelope;
        const nested =
          envelope.data && typeof envelope.data === "object"
            ? (envelope.data as TListEnvelope)
            : envelope;
        return {
          data: getArray<TAssignmentBooking>(response),
          meta: nested.meta ?? envelope.meta,
        };
      },
      providesTags: ["Booking"],
    }),

    getWorkersForAssignment: builder.query<TAssignmentWorker[], void>({
      query: () => ({
        url: "/workers",
        method: "GET",
        params: { page: 1, limit: 100 },
      }),
      transformResponse: (response: unknown) =>
        getArray<TAssignmentWorker>(response),
      providesTags: ["Worker"],
    }),

    getBookingWorkerRoster: builder.query<
      TAssignmentWorkerAvailability[],
      { bookingId: string; crossSociety?: boolean }
    >({
      query: ({ bookingId, crossSociety }) => ({
        url: `/bookings/${bookingId}/worker-roster`,
        method: "GET",
        params: crossSociety ? { crossSociety: "true" } : undefined,
      }),
      transformResponse: (response: unknown) =>
        getArray<TAssignmentWorkerAvailability>(response),
      providesTags: (_result, _error, arg) => [
        { type: "Booking", id: arg.bookingId },
      ],
    }),

    assignWorkerToBooking: builder.mutation<
      unknown,
      { bookingId: string; workerId: string }
    >({
      query: ({ bookingId, workerId }) => ({
        url: `/bookings/${bookingId}/assign-worker`,
        method: "PATCH",
        body: { workerId },
      }),
      invalidatesTags: ["Booking"],
    }),
    assignWorkerToMembershipRange: builder.mutation<
      {
        data: {
          assignedCount: number;
          pauseRequestCount: number;
          unassignedCount: number;
          unassignedDates: string[];
        };
      },
      {
        membershipId: string;
        workerId: string;
        startDate: string;
        endDate: string;
      }
    >({
      query: ({ membershipId, ...body }) => ({
        url: `/bookings/memberships/${membershipId}/assign-worker`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["Booking"],
    }),
    assignWorkerToBookingRange: builder.mutation<
      {
        data: {
          assignedCount: number;
          pauseRequestCount: number;
          failedCount: number;
          failedBookings: Array<{ bookingId: string; reason: string }>;
        };
      },
      {
        bookingIds: string[];
        workerId: string;
        startDate: string;
        endDate: string;
      }
    >({
      query: (body) => ({
        url: "/bookings/assign-worker/range",
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["Booking"],
    }),
    createBookingScheduleOffer: builder.mutation<
      unknown,
      {
        bookingId: string;
        body: { bookingDate: string; bookingTime: string; reason: string };
      }
    >({
      query: ({ bookingId, body }) => ({
        url: `/bookings/${bookingId}/schedule-offer`,
        method: "POST",
        body,
      }),
      invalidatesTags: ["Booking", "BookingNew"],
    }),

    autoAssignUnassignedBookings: builder.mutation<
      { data: TAutoAssignmentResult },
      { from: string; to: string }
    >({
      query: (body) => ({
        url: "/bookings/auto-assign",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Booking"],
    }),
  }),
});

export const {
  useGetBookingsForAssignmentQuery,
  useLazyGetBookingsForAssignmentQuery,
  useGetWorkersForAssignmentQuery,
  useGetBookingWorkerRosterQuery,
  useAssignWorkerToBookingMutation,
  useAssignWorkerToMembershipRangeMutation,
  useAssignWorkerToBookingRangeMutation,
  useCreateBookingScheduleOfferMutation,
  useAutoAssignUnassignedBookingsMutation,
} = bookingAssignmentApi;
