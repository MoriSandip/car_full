import {api} from './api';
import type {Booking, WorkerAttendance, WorkerDashboard} from './types';

type ApiResponse<T> = {success: boolean; data: T};
export type WorkerProfile = {
  _id: string;
  name: string;
  email: string;
  phone: string;
  address?: string;
  imageUrl?: string;
  status: string;
  createdAt?: string;
  updatedAt?: string;
};
type ListEnvelope<T> = {
  success: boolean;
  data: T[];
  meta?: {page: number; limit: number; total: number; totalPage: number};
};
type RawListResponse<T> = {
  success: boolean;
  data?:
    | T[]
    | {
        data?: T[];
        result?: T[];
        results?: T[];
        docs?: T[];
        items?: T[];
        meta?: ListEnvelope<T>['meta'];
      };
  meta?: ListEnvelope<T>['meta'];
};

type AttendanceHistory = {
  records: WorkerAttendance[];
  meta: {page: number; limit: number; total: number; totalPages: number};
};

export type WorkerShiftRecord = {
  _id: string;
  shiftDate: string;
  startTime: string;
  endTime: string;
  societyId:
    | string
    | {
        _id: string;
        name: string;
        latitude?: number;
        longitude?: number;
      };
  attendanceRadiusMeters?: 400 | 500;
};

export type WorkerLeaveRequest = {
  _id: string;
  startDate: string;
  endDate: string;
  leaveType: 'Paid' | 'Unpaid';
  halfDay: boolean;
  reason: string;
  requestType?: 'Leave' | 'TaskPause';
  bookingId?: string | {_id: string; bookingDate: string; bookingTime: string; serviceNameSnapshot: string};
  status: 'Pending' | 'Approved' | 'Rejected' | 'Cancelled';
  reviewNote?: string;
};

export type WorkerPayroll = {
  _id: string;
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
  status: 'Draft' | 'Approved' | 'Paid';
  paidAt?: string;
  paymentReference?: string;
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
  customerId?: {
    name?: string;
    email?: string;
    phone?: string;
    address?: string;
    imageUrl?: string;
  };
  amount: number;
  currency: string;
  provider: 'Cash';
  status: 'Pending' | 'Paid' | 'Failed' | 'Refunded';
  reference?: string;
  recordedBy?: {name?: string};
  recordedByWorker?: {name?: string};
  refundReference?: string;
  refundReason?: string;
  createdAt: string;
  verifiedAt?: string;
  refundedAt?: string;
};

type WorkerCashTransactions = {
  success: boolean;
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

const normalizeList = <T,>(response: RawListResponse<T>): ListEnvelope<T> => {
  if (Array.isArray(response.data)) {
    return {success: response.success, data: response.data, meta: response.meta};
  }
  const nested = response.data;
  return {
    success: response.success,
    data:
      nested?.data ??
      nested?.result ??
      nested?.results ??
      nested?.docs ??
      nested?.items ??
      [],
    meta: response.meta ?? nested?.meta,
  };
};

export const workerApi = api.injectEndpoints({
  endpoints: builder => ({
    getWorkerDashboard: builder.query<ApiResponse<WorkerDashboard>, void>({
      query: () => '/workers/dashboard',
      providesTags: ['Bookings', 'Profile'],
    }),
    getMyAttendance: builder.query<ApiResponse<WorkerAttendance | null>, void>({
      query: () => '/workers/attendance/me',
      providesTags: ['Attendance'],
    }),
    getMyShift: builder.query<ApiResponse<WorkerShiftRecord | null>, void>({
      query: () => '/workers/shifts/mine',
      providesTags: ['WorkerShifts'],
    }),
    getMyAttendanceHistory: builder.query<
      ApiResponse<AttendanceHistory>,
      {page: number; limit: number}
    >({
      query: params => ({
        url: '/workers/attendance/my-history',
        params,
      }),
      providesTags: ['Attendance'],
    }),
    getMyCashTransactions: builder.query<
      WorkerCashTransactions,
      {
        page?: number;
        limit?: number;
        status?: 'Pending' | 'Paid' | 'Failed' | 'Refunded';
        from?: string;
        to?: string;
      } | void
    >({
      query: params => ({
        url: '/workers/cash-transactions',
        params: params ?? {},
      }),
      providesTags: ['Bookings'],
    }),
    getMyLeaves: builder.query<ApiResponse<WorkerLeaveRequest[]>, void>({
      query: () => '/workers/leaves/mine',
      providesTags: ['LeaveRequests'],
    }),
    requestLeave: builder.mutation<
      ApiResponse<WorkerLeaveRequest>,
      {startDate: string; endDate: string; leaveType: 'Paid' | 'Unpaid'; halfDay: boolean; reason: string; requestType?: 'Leave' | 'TaskPause'; bookingId?: string}
    >({
      query: body => ({url: '/workers/leaves', method: 'POST', body}),
      invalidatesTags: ['LeaveRequests'],
    }),
    cancelLeave: builder.mutation<ApiResponse<WorkerLeaveRequest>, string>({
      query: id => ({url: `/workers/leaves/${id}`, method: 'DELETE'}),
      invalidatesTags: ['LeaveRequests'],
    }),
    getMyPayroll: builder.query<ApiResponse<WorkerPayroll[]>, void>({
      query: () => '/workers/payroll/mine',
      providesTags: ['Payroll'],
    }),
    punchAttendance: builder.mutation<
      ApiResponse<WorkerAttendance>,
      {
        action: 'in' | 'out';
        selfie: string;
        latitude?: number;
        longitude?: number;
      }
    >({
      query: ({action, ...body}) => ({
        url: `/workers/attendance/punch-${action}`,
        method: 'POST',
        body,
      }),
      invalidatesTags: ['Attendance'],
    }),
    getAssignedBookings: builder.query<
      ListEnvelope<Booking>,
      {
        page?: number;
        limit?: number;
        status?: string;
        search?: string;
        from?: string;
        toExclusive?: string;
      } | void
    >({
      async queryFn(params, _queryApi, _extraOptions, baseQuery) {
        const {
          status,
          search,
          from,
          toExclusive,
        } = params ?? {};
        const pageSize = 100;
        const page = Math.max(1, params?.page ?? 1);
        const response = await baseQuery({
          url: '/workers/assigned-bookings',
          params: {
            page,
            limit: pageSize,
            ...(from ? {from} : {}),
            ...(toExclusive ? {toExclusive} : {}),
            ...(status && status !== 'All' ? {status} : {}),
            ...(search?.trim() ? {search: search.trim()} : {}),
          },
        });
        if (response.error) return {error: response.error};
        const normalized = normalizeList(
          response.data as RawListResponse<Booking>,
        );
        return {
          data: normalized,
        };
      },
      providesTags: ['Bookings'],
    }),
    performWorkAction: builder.mutation<
      ApiResponse<Booking>,
      {
        bookingId: string;
        action: 'start' | 'stop' | 'resume' | 'done';
        cashReceived?: boolean;
        completionOtp?: string;
        latitude?: number;
        longitude?: number;
      }
    >({
      query: ({bookingId, action, cashReceived, completionOtp, latitude, longitude}) => ({
        url: `/workers/assigned-bookings/${bookingId}/work-action`,
        method: 'PATCH',
        body: {
          action,
          ...(cashReceived === undefined ? {} : {cashReceived}),
          ...(completionOtp ? {completionOtp} : {}),
          ...(typeof latitude === 'number' ? {latitude} : {}),
          ...(typeof longitude === 'number' ? {longitude} : {}),
        },
      }),
      invalidatesTags: ['Bookings'],
    }),
    respondToAssignment: builder.mutation<
      ApiResponse<Booking>,
      {bookingId: string; response: 'accept' | 'decline'}
    >({
      query: ({bookingId, response}) => ({
        url: `/workers/assigned-bookings/${bookingId}/assignment-response`,
        method: 'POST',
        body: {response},
      }),
      invalidatesTags: ['Bookings'],
    }),
    verifyAssignedVehicleQr: builder.mutation<
      ApiResponse<{
        bookingId: string;
        verifiedAt: string;
        car: {registrationNumber: string; make: string; model: string};
      }>,
      {bookingId: string; qrToken: string}
    >({
      query: ({bookingId, qrToken}) => ({
        url: `/workers/assigned-bookings/${bookingId}/verify-vehicle`,
        method: 'POST',
        body: {qrToken},
      }),
      invalidatesTags: ['Bookings'],
    }),
    reportAssignedCustomerNoShow: builder.mutation<
      ApiResponse<Booking>,
      string
    >({
      query: bookingId => ({
        url: `/workers/assigned-bookings/${bookingId}/customer-no-show`,
        method: 'POST',
        body: {},
      }),
      invalidatesTags: ['Bookings'],
    }),
    updateAssignedBookingEta: builder.mutation<
      ApiResponse<Pick<Booking, 'workerEtaAt' | 'workerEtaUpdatedAt'>>,
      {bookingId: string; etaMinutes: number}
    >({
      query: ({bookingId, etaMinutes}) => ({
        url: `/workers/assigned-bookings/${bookingId}/eta`,
        method: 'PATCH',
        body: {etaMinutes},
      }),
      invalidatesTags: ['Bookings'],
    }),
    updateCleaningProgress: builder.mutation<
      ApiResponse<Booking>,
      {
        bookingId: string;
        progress: {
          beforePhoto?: string;
          afterPhoto?: string;
          cleaningChecklist?: {
            exteriorWash: boolean;
            interiorCleaning: boolean;
            dashboard: boolean;
            tyreDressing: boolean;
            vacuumCleaning: boolean;
          };
          vehicleInspection?: NonNullable<Booking['vehicleInspection']>;
          workerNotes?: string;
        };
      }
    >({
      query: ({bookingId, progress}) => ({
        url: `/workers/assigned-bookings/${bookingId}/progress`,
        method: 'PATCH',
        body: progress,
      }),
      invalidatesTags: ['Bookings'],
    }),
    getWorkerProfile: builder.query<ApiResponse<WorkerProfile>, void>({
      query: () => '/workers/me',
      providesTags: ['Profile'],
    }),
    updateWorkerProfile: builder.mutation<
      ApiResponse<WorkerProfile>,
      Partial<Pick<WorkerProfile, 'name' | 'email' | 'phone' | 'address' | 'imageUrl'>> & {
        currentPassword?: string;
        newPassword?: string;
        confirmPassword?: string;
      }
    >({
      query: body => ({url: '/workers/me', method: 'PATCH', body}),
      invalidatesTags: ['Profile'],
    }),
  }),
});

export const {
  useGetWorkerDashboardQuery,
  useGetAssignedBookingsQuery,
  useLazyGetAssignedBookingsQuery,
  usePerformWorkActionMutation,
  useRespondToAssignmentMutation,
  useVerifyAssignedVehicleQrMutation,
  useReportAssignedCustomerNoShowMutation,
  useUpdateAssignedBookingEtaMutation,
  useUpdateCleaningProgressMutation,
  useGetWorkerProfileQuery,
  useUpdateWorkerProfileMutation,
  useGetMyAttendanceQuery,
  useGetMyShiftQuery,
  useGetMyLeavesQuery,
  useRequestLeaveMutation,
  useCancelLeaveMutation,
  useGetMyPayrollQuery,
  useGetMyAttendanceHistoryQuery,
  useGetMyCashTransactionsQuery,
  usePunchAttendanceMutation,
} = workerApi;
