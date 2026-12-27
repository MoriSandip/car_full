
import { baseApi } from "@/redux/api/baseApi";

export type TWorkerStatus = "ACTIVE" | "INACTIVE";
export type TWorkerVerificationStatus = "Pending" | "Verified";

export interface TWorker {
  _id: string;
  workerCode?: string;
  name: string;
  email: string;
  phone: string;
  societyIds?: string[];
  status: TWorkerStatus;
  verificationStatus?: TWorkerVerificationStatus;
  verifiedAt?: string | null;
  verifiedBy?: string | null;
  address?: string;
  imageUrl?: string;
  isExperienced?: boolean;
  isTrialWorker?: boolean;
  monthlySalary: number;
  lastActiveAt?: string | null;
  assignmentRecovery?: {
    reassigned: number;
    unassigned: number;
    membershipsUnassigned: number;
  };
  createdAt?: string;
  updatedAt?: string;
}

export type TWorkerPayload = {
  name: string;
  email: string;
  phone: string;
  societyIds?: string[];
  password?: string;
  status: TWorkerStatus;
  address?: string;
  imageUrl?: string;
  isExperienced?: boolean;
  isTrialWorker?: boolean;
  monthlySalary?: number;
};

export type WorkerCashTransaction = {
  _id: string;
  bookingId?: {
    _id: string;
    bookingDate: string;
    bookingTime: string;
    serviceNameSnapshot: string;
    status: string;
    paymentType?: string;
    paymentMethod?: string;
    carId?: {
      registrationNumber?: string;
      make?: string;
      model?: string;
    };
  };
  customerId?: { name?: string; email?: string; phone?: string };
  amount: number;
  currency: string;
  provider: "Cash";
  status: "Pending" | "Paid" | "Failed" | "Refunded";
  reference?: string;
  recordedBy?: { name?: string };
  recordedByWorker?: { name?: string };
  refundReference?: string;
  refundReason?: string;
  createdAt: string;
  verifiedAt?: string;
  refundedAt?: string;
};

export type WorkerCashTransactions = {
  data: WorkerCashTransaction[];
  meta?: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    summary?: {
      transactionCount: number;
      paidCount: number;
      paidAmount: number;
      refundedAmount: number;
    };
  };
};

export interface TWorkerListParams {
  searchTerm?: string;
  search?: string;
  status?: TWorkerStatus | "";
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}

export interface TWorkerListResponse {
  data: TWorker[];
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    totalPages?: number;
  };
}

export interface TWorkerStats {
  total: number;
  active: number;
  inactive: number;
}

export interface TWorkerLoginResponse {
  accessToken: string;
  worker: TWorker;
}

export type WorkerAttendance = {
  _id: string;
  societyId?: string;
  dateKey: string;
  punchInAt: string;
  punchInSelfie: string;
  punchInLatitude?: number;
  punchInLongitude?: number;
  punchInDistanceMeters?: number;
  punchOutAt?: string | null;
  punchOutSelfie?: string | null;
  punchOutLatitude?: number | null;
  punchOutLongitude?: number | null;
  punchOutDistanceMeters?: number | null;
};

export type WorkerShift = {
  _id: string;
  workerId: string | Pick<TWorker, "_id" | "name" | "email">;
  societyId:
    | string
    | {
        _id: string;
        name: string;
        latitude?: number;
        longitude?: number;
      };
  shiftDate: string;
  startTime: string;
  endTime: string;
  attendanceRadiusMeters?: 400 | 500;
};

export type WorkerShiftList = {
  data: WorkerShift[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

export type WorkerShiftPayload = {
  workerId: string;
  societyId: string;
  shiftDate: string;
  startTime: string;
  endTime: string;
};

export type WorkerShiftRangePayload = Omit<WorkerShiftPayload, "shiftDate"> & {
  startDate: string;
  endDate: string;
};

export type WorkerShiftRangeResult = {
  created: WorkerShift[];
  failures: { date: string; message: string }[];
};

export type DailyAttendanceReport = {
  date: string;
  summary: {
    totalWorkers: number;
    scheduled: number;
    present: number;
    absent: number;
    notScheduled: number;
  };
  records: {
    worker: Pick<TWorker, "_id" | "name" | "email" | "phone">;
    attendance: WorkerAttendance | null;
    shift: {
      startTime: string;
      endTime: string;
      societyId: string | { name: string };
    } | null;
    status: "PRESENT" | "ABSENT" | "NOT_SCHEDULED";
  }[];
  meta?: {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  };
};

export type WorkerAttendanceHistory = {
  records: WorkerAttendance[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

export type WorkerListPage<T> = {
  data: T[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
};

export type WorkerLeaveRequest = {
    _id: string;
    workerId: string | { _id: string; name: string };
    startDate: string;
    endDate: string;
    leaveType: "Paid" | "Unpaid";
    halfDay: boolean;
    reason: string;
    requestType?: "Leave" | "TaskPause";
    bookingId?: string | {
      _id: string;
      bookingDate: string;
      bookingTime: string;
      serviceNameSnapshot: string;
      workerId?: string | { _id: string; name: string } | null;
    };
    status: "Pending" | "Approved" | "Rejected" | "Cancelled";
    reviewNote?: string;
    affectedBookings?: {
      _id: string;
      bookingDate: string;
      bookingTime: string;
      serviceNameSnapshot: string;
      societyId?: string | { name?: string };
      carId?: string | { registrationNumber?: string };
    }[];
};

export type PauseTaskWorkerRosterEntry = {
  _id: string;
  name: string;
  isAvailable: boolean;
  availabilityStatus: string;
  tasks: {
    bookingId: string;
    bookingTime: string;
    serviceNameSnapshot: string;
    status: string;
  }[];
};

export type PauseTaskAssignmentResult = {
  bookingId: string;
  workerId: string;
};

export type WorkerPayroll = {
    _id: string;
    workerId: string | { _id: string; name: string };
    periodStart: string;
    periodEnd: string;
    monthlySalary: number;
    basePay: number;
    absentDays: number;
    paidLeaveDays: number;
    unpaidLeaveDays: number;
    overtimeHours: number;
    overtimePay: number;
    deductions: number;
    incentiveAmount: number;
    incentiveNote?: string;
    additionalDeductionAmount: number;
    deductionNote?: string;
    grossPay: number;
    netPay: number;
    currency: string;
    status: "Draft" | "Approved" | "Paid";
    paidAt?: string;
    paymentReference?: string;
};

const unwrap = (response: any) => response?.data ?? response;

const unwrapNullable = <T,>(response: unknown): T | null => {
  if (
    typeof response !== "object" ||
    response === null ||
    !("data" in response)
  ) {
    throw new Error("Invalid attendance response.");
  }
  const data = response.data;
  if (data === null) return null;
  if (typeof data !== "object" || data === null || !("_id" in data)) {
    throw new Error("Invalid attendance response.");
  }
  return data as T;
};

const getArray = (response: any): any[] => {
  const candidates = [
    response?.data,
    response?.data?.data,
    response?.data?.result,
    response?.data?.results,
    response?.data?.docs,
    response?.data?.items,
    response?.result,
    response?.results,
    response?.docs,
    response?.items,
    response,
  ];

  return candidates.find(Array.isArray) ?? [];
};

export const workerApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getWorkers: builder.query<
      TWorkerListResponse,
      TWorkerListParams | void
    >({
      query: (params) => ({
        url: "/workers",
        method: "GET",
        params: params || {},
      }),
      transformResponse: (response: any): TWorkerListResponse => ({
        data: getArray(response),
        meta:
          response?.meta ??
          response?.data?.meta ??
          response?.data?.data?.meta,
      }),
      providesTags: (result) =>
        result
          ? [
              ...result.data.map(({ _id }) => ({
                type: "Worker" as const,
                id: _id,
              })),
              { type: "Worker" as const, id: "LIST" },
              { type: "Worker" as const, id: "STATS" },
            ]
          : [
              { type: "Worker" as const, id: "LIST" },
              { type: "Worker" as const, id: "STATS" },
            ],
    }),

    getSingleWorker: builder.query<TWorker, string>({
      query: (id) => ({ url: `/workers/${id}` }),
      transformResponse: unwrap,
      providesTags: (_result, _error, id) => [
        { type: "Worker", id },
      ],
    }),

    getWorkerStats: builder.query<TWorkerStats, void>({
      query: () => ({ url: "/workers/stats" }),
      transformResponse: unwrap,
      providesTags: [{ type: "Worker", id: "STATS" }],
    }),

    createWorker: builder.mutation<TWorker, TWorkerPayload>({
      query: (body) => ({
        url: "/workers",
        method: "POST",
        body,
      }),
      transformResponse: unwrap,
      invalidatesTags: [
        { type: "Worker", id: "LIST" },
        { type: "Worker", id: "STATS" },
      ],
    }),

    updateWorker: builder.mutation<
      TWorker,
      { id: string; data: Partial<TWorkerPayload> }
    >({
      query: ({ id, data }) => ({
        url: `/workers/${id}`,
        method: "PATCH",
        body: data,
      }),
      transformResponse: unwrap,
      invalidatesTags: (_result, _error, { id }) => [
        { type: "Worker", id },
        { type: "Worker", id: "LIST" },
        { type: "Worker", id: "STATS" },
      ],
    }),

    verifyWorker: builder.mutation<TWorker, string>({
      query: (id) => ({
        url: `/workers/${id}/verification`,
        method: "POST",
        body: { confirm: true },
      }),
      transformResponse: unwrap,
      invalidatesTags: (_result, _error, id) => [
        { type: "Worker", id },
        { type: "Worker", id: "LIST" },
      ],
    }),

    deleteWorker: builder.mutation<TWorker, string>({
      query: (id) => ({
        url: `/workers/${id}`,
        method: "DELETE",
      }),
      transformResponse: unwrap,
      invalidatesTags: [
        { type: "Worker", id: "LIST" },
        { type: "Worker", id: "STATS" },
      ],
    }),
getMyProfile: builder.query<any, void>({
  query: () => ({
    url: "/workers/me",
    method: "GET",
  }),
  providesTags: ["Worker"],
}),
updateMyProfile: builder.mutation<
  TWorker,
  Partial<Pick<TWorker, "name" | "email" | "phone" | "address" | "imageUrl">>
>({
  query: (body) => ({
    url: "/workers/me",
    method: "PATCH",
    body,
  }),
  transformResponse: unwrap,
  invalidatesTags: ["Worker"],
}),
    getWorkerDashboard: builder.query({
      query: () => ({
        url: "/workers/dashboard",
        method: "GET",
      }),
      providesTags: ["Worker"],
    }),
     getWorkerAssignedBookings: builder.query<
      unknown,
      {
        page?: number;
        limit?: number;
        status?: string;
        search?: string;
        from?: string;
        toExclusive?: string;
        selectedDate?: string;
        sortBy?: string;
        sortOrder?: "asc" | "desc";
      }
    >({
      query: ({
        page = 1,
        limit = 25,
        status,
        search,
        from,
        toExclusive,
        selectedDate,
        sortBy,
        sortOrder,
      } = {}) => ({
        url: '/workers/assigned-bookings',
        method: 'GET',
        params: {
          page,
          limit,
          ...(from ? {from} : {}),
          ...(toExclusive ? {toExclusive} : {}),
          ...(selectedDate ? {selectedDate} : {}),
          ...(status && status !== 'All' ? { status } : {}),
          ...(search ? { search } : {}),
          ...(sortBy ? { sortBy } : {}),
          ...(sortOrder ? { sortOrder } : {}),
        },
      }),
      providesTags: ['Worker'],
    }),

updateWorkerBookingWorkAction: builder.mutation<
  any,
  {
    id: string;
    action: "start" | "stop" | "resume" | "done";
    cashReceived?: boolean;
    completionOtp?: string;
  }
>({
  query: ({ id, action, cashReceived, completionOtp }) => ({
    url: `/workers/assigned-bookings/${id}/work-action`,
    method: "PATCH",
    body: {
      action,
      ...(cashReceived === undefined ? {} : { cashReceived }),
      ...(completionOtp ? { completionOtp } : {}),
    },
  }),
  invalidatesTags: ["Worker", "PaymentTransactions"],
}),
respondToWorkerAssignment: builder.mutation<
  unknown,
  { id: string; response: "accept" | "decline" }
>({
  query: ({ id, response }) => ({
    url: `/workers/assigned-bookings/${id}/assignment-response`,
    method: "POST",
    body: { response },
  }),
  invalidatesTags: ["Worker"],
}),
verifyWorkerBookingVehicle: builder.mutation<
  { success: boolean; data: { bookingId: string; verifiedAt: string } },
  { id: string; qrToken: string }
>({
  query: ({ id, qrToken }) => ({
    url: `/workers/assigned-bookings/${id}/verify-vehicle`,
    method: "POST",
    body: { qrToken },
  }),
  invalidatesTags: ["Worker"],
}),
reportWorkerBookingCustomerNoShow: builder.mutation<unknown, { id: string }>({
  query: ({ id }) => ({
    url: `/workers/assigned-bookings/${id}/customer-no-show`,
    method: "POST",
    body: {},
  }),
  invalidatesTags: ["Worker"],
}),
updateWorkerBookingProgress: builder.mutation<
  unknown,
  {
    id: string;
    body: {
      beforePhoto?: string;
      afterPhoto?: string;
      cleaningChecklist?: {
        exteriorWash: boolean;
        interiorCleaning: boolean;
        dashboard: boolean;
        tyreDressing: boolean;
        vacuumCleaning: boolean;
      };
      vehicleInspection?: {
        vehicleCategoryMatches: "Yes" | "No";
        heavyDirt: "Yes" | "No";
        petHairOrStains: "Yes" | "No";
        preExistingDamage: "Yes" | "No";
        serviceApplicable: "Yes" | "No";
        waterAvailable: "Yes" | "No";
        electricityAvailable: "Yes" | "No";
        additionalServiceRequested: "Yes" | "No";
        notes?: string;
      };
      workerNotes?: string;
    };
  }
>({
  query: ({id, body}) => ({
    url: `/workers/assigned-bookings/${id}/progress`,
    method: "PATCH",
    body,
  }),
  invalidatesTags: ["Worker"],
}),
updateWorkerBookingEta: builder.mutation<
  unknown,
  {id: string; etaMinutes: number}
>({
  query: ({id, etaMinutes}) => ({
    url: `/workers/assigned-bookings/${id}/eta`,
    method: "PATCH",
    body: {etaMinutes},
  }),
  invalidatesTags: ["Worker"],
}),

    workerLogin: builder.mutation<
      TWorkerLoginResponse,
      { email: string; password: string }
    >({
      query: (body) => ({
        url: "/workers/login",
        method: "POST",
        body,
      }),
      transformResponse: unwrap,
    }),
    getMyAttendance: builder.query<WorkerAttendance | null, void>({
      query: () => ({ url: "/workers/attendance/me" }),
      transformResponse: (response) => unwrapNullable<WorkerAttendance>(response),
      providesTags: ["Attendance"],
    }),
    getMyShift: builder.query<WorkerShift | null, void>({
      query: () => ({ url: "/workers/shifts/mine" }),
      transformResponse: (response) => unwrapNullable<WorkerShift>(response),
      providesTags: ["WorkerShifts"],
    }),
    getWorkerShifts: builder.query<
      WorkerShift[] | WorkerShiftList,
      (
        | { date: string }
        | { month: string }
      ) & {
        page?: number;
        limit?: number;
        sortBy?: string;
        sortOrder?: "asc" | "desc";
      }
    >({
      query: (params) => ({ url: "/workers/shifts", params }),
      transformResponse: unwrap,
      providesTags: ["WorkerShifts"],
    }),
    createWorkerShift: builder.mutation<WorkerShift, WorkerShiftPayload>({
      query: (body) => ({ url: "/workers/shifts", method: "POST", body }),
      transformResponse: unwrap,
      invalidatesTags: ["WorkerShifts", "Attendance"],
    }),
    createWorkerShiftsInRange: builder.mutation<
      WorkerShiftRangeResult,
      WorkerShiftRangePayload
    >({
      query: (body) => ({ url: "/workers/shifts/range", method: "POST", body }),
      transformResponse: unwrap,
      invalidatesTags: ["WorkerShifts", "Attendance"],
    }),
    updateWorkerShift: builder.mutation<
      WorkerShift,
      { id: string; data: WorkerShiftPayload }
    >({
      query: ({ id, data }) => ({
        url: `/workers/shifts/${id}`,
        method: "PATCH",
        body: data,
      }),
      transformResponse: unwrap,
      invalidatesTags: ["WorkerShifts", "Attendance"],
    }),
    deleteWorkerShift: builder.mutation<WorkerShift, string>({
      query: (id) => ({ url: `/workers/shifts/${id}`, method: "DELETE" }),
      transformResponse: unwrap,
      invalidatesTags: ["WorkerShifts", "Attendance"],
    }),
    getMyCashTransactions: builder.query<
      WorkerCashTransactions,
      {
        page?: number;
        limit?: number;
        status?: "Pending" | "Paid" | "Failed" | "Refunded";
        from?: string;
        to?: string;
        sortBy?: string;
        sortOrder?: "asc" | "desc";
      } | void
    >({
      query: (params) => ({
        url: "/workers/cash-transactions",
        params: params ?? {},
      }),
      providesTags: ["PaymentTransactions"],
    }),
    getMyAttendanceHistory: builder.query<
      WorkerAttendanceHistory,
      {
        page?: number;
        limit?: number;
        sortBy?: string;
        sortOrder?: "asc" | "desc";
      } | void
    >({
      query: (params) => ({
        url: "/workers/attendance/my-history",
        params: params ?? { page: 1, limit: 10 },
      }),
      transformResponse: unwrap,
      providesTags: ["Attendance"],
    }),
    punchAttendance: builder.mutation<
      WorkerAttendance,
      {
        action: "in" | "out";
        selfie: string;
        latitude?: number;
        longitude?: number;
      }
    >({
      query: ({ action, ...body }) => ({
        url: `/workers/attendance/punch-${action}`,
        method: "POST",
        body,
      }),
      transformResponse: unwrap,
      invalidatesTags: ["Attendance"],
    }),
    getDailyAttendanceReport: builder.query<
      DailyAttendanceReport,
      {
        date: string;
        workerId?: string;
        page?: number;
        limit?: number;
        sortBy?: string;
        sortOrder?: "asc" | "desc";
      }
    >({
      query: (params) => ({ url: "/workers/attendance", params }),
      transformResponse: unwrap,
      providesTags: ["Attendance"],
    }),
    getMyLeaves: builder.query<WorkerLeaveRequest[], void>({
      query: () => ({ url: "/workers/leaves/mine" }),
      transformResponse: unwrap,
      providesTags: ["Leave"],
    }),
    requestLeave: builder.mutation<
      WorkerLeaveRequest,
      { startDate: string; endDate: string; leaveType: "Paid" | "Unpaid"; halfDay: boolean; reason: string; requestType?: "Leave" | "TaskPause"; bookingId?: string }
    >({
      query: (body) => ({ url: "/workers/leaves", method: "POST", body }),
      transformResponse: unwrap,
      invalidatesTags: ["Leave"],
    }),
    cancelLeave: builder.mutation<WorkerLeaveRequest, string>({
      query: (id) => ({ url: `/workers/leaves/${id}`, method: "DELETE" }),
      transformResponse: unwrap,
      invalidatesTags: ["Leave"],
    }),
    getAdminLeaves: builder.query<WorkerLeaveRequest[], void>({
      query: () => ({ url: "/workers/leaves" }),
      transformResponse: unwrap,
      providesTags: ["Leave"],
    }),
    getAdminPendingLeaves: builder.query<
      WorkerLeaveRequest[],
      { requestType?: "Leave" | "TaskPause" } | void
    >({
      query: (params) => ({
        url: "/workers/leaves",
        params: params
          ? { ...params, status: "Pending" }
          : { status: "Pending" },
      }),
      transformResponse: unwrap,
      providesTags: ["Leave"],
    }),
    getAdminLeaveHistory: builder.query<
      WorkerListPage<WorkerLeaveRequest>,
      {
        page: number;
        limit: number;
        sortBy: string;
        sortOrder: "asc" | "desc";
        requestType?: "Leave" | "TaskPause";
      }
    >({
      query: (params) => ({
        url: "/workers/leaves",
        params: { ...params, status: "Reviewed" },
      }),
      transformResponse: unwrap,
      providesTags: ["Leave"],
    }),
    getPauseTaskWorkerRoster: builder.query<
      PauseTaskWorkerRosterEntry[],
      string
    >({
      query: (id) => ({ url: `/workers/leaves/${id}/available-workers` }),
      transformResponse: unwrap,
      providesTags: ["Leave", "Worker"],
    }),
    reassignApprovedPauseTask: builder.mutation<
      PauseTaskAssignmentResult,
      { id: string; workerId: string }
    >({
      query: ({ id, ...body }) => ({
        url: `/workers/leaves/${id}/reassign`,
        method: "PATCH",
        body,
      }),
      transformResponse: unwrap,
      invalidatesTags: ["Leave", "Worker"],
    }),
    reviewLeave: builder.mutation<
      WorkerLeaveRequest,
      { id: string; decision: "Approved" | "Rejected"; leaveType: "Paid" | "Unpaid"; reviewNote?: string; reassignments: { bookingId: string; workerId: string }[]; reschedules?: { bookingId: string; bookingDate: string; bookingTime: string }[] }
    >({
      query: ({ id, ...body }) => ({ url: `/workers/leaves/${id}/review`, method: "PATCH", body }),
      transformResponse: unwrap,
      invalidatesTags: ["Leave", "Worker"],
    }),
    getMyPayroll: builder.query<WorkerPayroll[], void>({
      query: () => ({ url: "/workers/payroll/mine" }),
      transformResponse: unwrap,
      providesTags: ["Payroll"],
    }),
    getPayroll: builder.query<
      WorkerPayroll[] | WorkerListPage<WorkerPayroll>,
      {
        page?: number;
        limit?: number;
        sortBy?: string;
        sortOrder?: "asc" | "desc";
      } | void
    >({
      query: (params) => ({ url: "/workers/payroll", params: params ?? undefined }),
      transformResponse: unwrap,
      providesTags: ["Payroll"],
    }),
    generatePayroll: builder.mutation<
      WorkerPayroll[],
      { periodStart: string; periodEnd: string }
    >({
      query: (body) => ({ url: "/workers/payroll/generate", method: "POST", body }),
      transformResponse: unwrap,
      invalidatesTags: ["Payroll"],
    }),
    updatePayroll: builder.mutation<
      WorkerPayroll,
      {
        id: string;
        action: "adjust" | "approve" | "pay";
        paymentReference?: string;
        incentiveAmount?: number;
        incentiveNote?: string;
        additionalDeductionAmount?: number;
        deductionNote?: string;
      }
    >({
      query: ({ id, ...body }) => ({ url: `/workers/payroll/${id}`, method: "PATCH", body }),
      transformResponse: unwrap,
      invalidatesTags: ["Payroll"],
    }),
  }),
});

export const {
  useGetWorkersQuery,
  useLazyGetWorkersQuery,
  useGetSingleWorkerQuery,
  useGetWorkerStatsQuery,
  useCreateWorkerMutation,
  useUpdateWorkerMutation,
  useVerifyWorkerMutation,
  useDeleteWorkerMutation,
  useWorkerLoginMutation,
  useGetWorkerDashboardQuery,
  useGetWorkerAssignedBookingsQuery,
  useGetMyProfileQuery,
  useUpdateMyProfileMutation,
  useUpdateWorkerBookingWorkActionMutation,
  useRespondToWorkerAssignmentMutation,
  useVerifyWorkerBookingVehicleMutation,
  useReportWorkerBookingCustomerNoShowMutation,
  useUpdateWorkerBookingEtaMutation,
  useUpdateWorkerBookingProgressMutation,
  useGetMyAttendanceQuery,
  useGetMyShiftQuery,
  useGetWorkerShiftsQuery,
  useCreateWorkerShiftMutation,
  useCreateWorkerShiftsInRangeMutation,
  useUpdateWorkerShiftMutation,
  useDeleteWorkerShiftMutation,
  useGetMyAttendanceHistoryQuery,
  useGetMyCashTransactionsQuery,
  usePunchAttendanceMutation,
  useGetDailyAttendanceReportQuery,
  useGetMyLeavesQuery,
  useRequestLeaveMutation,
  useCancelLeaveMutation,
  useGetAdminLeavesQuery,
  useGetAdminPendingLeavesQuery,
  useGetAdminLeaveHistoryQuery,
  useGetPauseTaskWorkerRosterQuery,
  useReassignApprovedPauseTaskMutation,
  useReviewLeaveMutation,
  useGetMyPayrollQuery,
  useGetPayrollQuery,
  useGeneratePayrollMutation,
  useUpdatePayrollMutation,
} = workerApi;
