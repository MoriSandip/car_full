import { baseApi } from "@/redux/api/baseApi";

export const permissionModules = [
  "dashboard",
  "societies",
  "flats",
  "cars",
  "customers",
  "bookings",
  "workers",
  "attendancePayroll",
  "services",
  "memberships",
  "payments",
  "offers",
  "announcements",
  "reports",
  "inventory",
  "support",
  "users",
  "settings",
] as const;

export type PermissionModule = (typeof permissionModules)[number];
export type ModulePermission = { view: boolean; manage: boolean };
export type AdminPermissions = Record<PermissionModule, ModulePermission>;
export type CompanyFeatures = {
  bookings: boolean;
  customers: boolean;
  userManagement: boolean;
  societies: boolean;
  workers: boolean;
  inventory: boolean;
  offers: boolean;
  announcements: boolean;
  reports: boolean;
  memberships: boolean;
  payments: boolean;
  support: boolean;
  attendance: boolean;
  locationBasedAttendance: boolean;
  complaints: boolean;
  payroll: boolean;
  leaveManagement: boolean;
  employeeManagement: boolean;
  adminReports: boolean;
  adminSettings: boolean;
  automaticTaskAssignment: boolean;
  taskRescheduling: boolean;
  dataImportExport: boolean;
  customerCarQr: boolean;
  workerCarScan: boolean;
};
export type CompanyLimits = {
  maxBookingsPerMonth: number | null;
  maxWorkers: number | null;
  maxSocieties: number | null;
};
export type CompanyBranding = {
  logoUrl: string;
  appName: string;
  supportEmail: string;
  supportPhone: string;
  customDomain: string;
};
export type PlatformPlan = {
  _id: string;
  name: string;
  description?: string;
  price: number;
  currency: string;
  billingInterval: "MONTHLY" | "YEARLY";
  limits: CompanyLimits;
  features: CompanyFeatures;
  isActive: boolean;
};
export type AdminRole = {
  _id: string;
  name: string;
  description?: string;
  permissions: AdminPermissions;
  isActive: boolean;
  createdAt?: string;
};

export type AdminAccess = {
  isSuperAdmin: boolean;
  role: { _id: string; name: string } | null;
  permissions: AdminPermissions;
  features?: CompanyFeatures | null;
  subscriptionStatus?: string;
  subscriptionRenewalAt?: string | null;
  supportMode?: boolean;
  supportPage?: PermissionModule;
  supportEditAllowed?: boolean;
  societies?: SettingsSociety[];
};

export type CompanyFeatureAccess = {
  features: CompanyFeatures;
};

export type CompanySupportRequest = {
  _id: string;
  companyId:
    | string
    | { _id: string; name?: string; email?: string };
  openedBy:
    | string
    | { _id: string; name?: string; email?: string };
  requestedPage: Exclude<PermissionModule, "dashboard">;
  accessLevel: "VIEW" | "EDIT";
  description: string;
  status: "OPEN" | "IN_PROGRESS" | "RESOLVED" | "CLOSED";
  closedAt?: string | null;
  resolvedAt?: string | null;
  reopenedAt?: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CompanySupportRequestInput = {
  requestedPage: Exclude<PermissionModule, "dashboard">;
  accessLevel: "VIEW" | "EDIT";
  description: string;
};

export type CompanySupportRequestPage = {
  items: CompanySupportRequest[];
  total: number;
  page: number;
  limit: number;
  pages: number;
  counts: Record<CompanySupportRequest["status"], number>;
};

export type DataDeletionTargetType =
  | "society" | "flat" | "car" | "customer" | "worker" | "wash-service"
  | "plan" | "membership" | "booking" | "worker-shift" | "attendance"
  | "leave" | "payroll" | "inventory-item" | "inventory-supplier"
  | "inventory-stock" | "inventory-purchase-order" | "offer"
  | "complaint" | "payment-transaction";

export type DataDeletionRequestStatus =
  "PENDING" | "APPROVED" | "REJECTED" | "CANCELLED";

export type DataDeletionRequest = {
  _id: string;
  companyId: string | { _id: string; name?: string; email?: string };
  requestedBy: string | { _id: string; name?: string; email?: string };
  reviewedBy?: string | { _id: string; name?: string; email?: string } | null;
  targetType: DataDeletionTargetType;
  targetId: string;
  recordLabel: string;
  reason: string;
  status: DataDeletionRequestStatus;
  reviewedAt?: string | null;
  reviewNote?: string;
  softDeletedAt?: string | null;
  softDeleted: boolean;
  dependencySummary: Array<{
    targetType: string;
    label: string;
    count: number;
    childIds: string[];
  }>;
  cascadeApproved: boolean;
  cascadeTargets: Array<{
    targetType: string;
    targetId: string;
    recordLabel: string;
  }>;
  createdAt: string;
  updatedAt: string;
};

export type DataDeletionRequestPage = {
  items: DataDeletionRequest[];
  total: number;
  page: number;
  limit: number;
  pages: number;
};

export type AdminAccount = {
  _id: string;
  name: string;
  email: string;
  phone?: string;
  userStatus: string;
  adminRoleId: string | { _id: string; name: string } | null;
  companyId: string | { _id: string; name: string } | null;
  societyIds: string[];
};

export type AdminAccountPage = {
  items: AdminAccount[];
  total: number;
  page: number;
  limit: number;
  pages: number;
};

export type AdminAccountUpdate = {
  name?: string;
  phone?: string;
  adminRoleId?: string;
  companyId?: string;
};

export type SettingsSociety = {
  _id: string;
  name: string;
  status: string;
  latitude?: number | null;
  longitude?: number | null;
};

export type Company = {
  _id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state?: string;
  pincode?: string;
  status: "ACTIVE" | "INACTIVE";
  isDefault: boolean;
  planId?: string | Pick<PlatformPlan, "_id" | "name" | "price" | "currency" | "billingInterval"> | null;
  subscriptionStatus?: "UNASSIGNED" | "TRIAL" | "ACTIVE" | "PAST_DUE" | "SUSPENDED" | "CANCELLED";
  paymentStatus?: "UNPAID" | "PENDING" | "PAID" | "OVERDUE";
  subscriptionStartedAt?: string | null;
  subscriptionRenewalAt?: string | null;
  subscriptionPrice?: number;
  subscriptionCurrency?: string;
  subscriptionNotes?: string;
  limits?: CompanyLimits;
  features?: CompanyFeatures;
  branding?: CompanyBranding;
  usage?: {
    bookingsThisMonth: number;
    activeWorkers: number;
    societies: number;
  };
  createdAt?: string;
};

export type MyCompanyDetails = Pick<
  Company,
  | "_id"
  | "name"
  | "email"
  | "phone"
  | "address"
  | "city"
  | "state"
  | "pincode"
  | "status"
  | "createdAt"
>;

export type CompanyInput = Pick<
  Company,
  "name" | "email" | "phone" | "address" | "city"
> &
  Partial<Pick<Company, "state" | "pincode">>;

export type PlatformCompanyStats = {
  company: Pick<Company, "_id" | "name" | "status" | "isDefault">;
  bookings: number;
  customers: number;
  workers: number;
  revenue: number;
  onboarding: {
    completedSteps: number;
    totalSteps: number;
    percentage: number;
    checklist: Array<{
      key: string;
      label: string;
      done: boolean;
      count?: number;
    }>;
  };
};

export type PlatformOverview = {
  metrics: {
    totalCompanies: number;
    activeCompanies: number;
    bookings: number;
    customers: number;
    activeWorkers: number;
    paidRevenue: number;
    currency: string;
  };
  companies: PlatformCompanyStats[];
};

export type CompanyReportRow = {
  companyId: string;
  companyName: string;
  bookings: number;
  bookingsThisMonth: number;
  customersCreated: number;
  activeWorkers: number;
  societies: number;
  paidRevenue: number;
  refundedAmount: number;
  successfulPayments: number;
  paymentAttempts: number;
  failedPayments: number;
  refundedPayments: number;
  currency: string;
  limits: CompanyLimits;
};

export type CompanyDataImportResult = {
  type: "customers" | "vehicles" | "services" | "workers";
  total: number;
  created: number;
  failed: number;
  errors: Array<{ row: number; message: string }>;
};

export type AdminAuditLog = {
  _id: string;
  action: string;
  actorEmail?: string;
  actorRole: string;
  targetType: string;
  targetId?: string;
  companyId?: string | { _id: string; name: string };
  details?: Record<string, unknown>;
  ip?: string;
  userAgent?: string;
  createdAt: string;
};

export type AdminAuditLogPage = {
  items: AdminAuditLog[];
  total: number;
  page: number;
  limit: number;
  pages: number;
};

export type UserActivityLog = {
  _id: string;
  actorId?: string;
  actorName?: string;
  actorEmail?: string;
  actorRole: "ADMIN" | "SUPER_ADMIN" | "CUSTOMER" | "WORKER" | "USER";
  companyId?: string | { _id: string; name: string };
  method: string;
  path: string;
  statusCode: number;
  source: "web" | "mobile" | "unknown";
  ip?: string;
  userAgent?: string;
  durationMs: number;
  createdAt: string;
};

export type UserActivityLogPage = {
  items: UserActivityLog[];
  total: number;
  page: number;
  limit: number;
  pages: number;
};

export type AppSettings = {
  general: {
    appName: string;
    supportEmail: string;
    supportPhone: string;
  };
  booking: {
    allowSameDayBookings: boolean;
    maxAdvanceDays: number;
    cancellationCutoffHours: number;
    reschedulingCutoffHours: number;
  };
  operations: {
    businessHours: Array<{
      dayOfWeek: number;
      isOpen: boolean;
      opensAt: string;
      closesAt: string;
      secondShift: { opensAt: string; closesAt: string } | null;
    }>;
    holidays: Array<{ date: string; label: string }>;
    bookingSuspended: boolean;
    suspensionReason: string;
    weatherPause: boolean;
    weatherMessage: string;
    waterAvailable: boolean;
    equipmentAvailable: boolean;
    servicePriceOverrides: Array<{ serviceId: string; price: number }>;
  };
};

export type AppSettingsPatch = {
  general?: Partial<AppSettings["general"]>;
  booking?: Partial<AppSettings["booking"]>;
  operations?: AppSettings["operations"];
};

export type AppConfiguration = {
  global: AppSettings;
  societyOverride: AppSettingsPatch | null;
  effective: AppSettings;
};

type ApiResponse<T> = {
  success: boolean;
  message: string;
  data: T;
};

type ListMeta = { page: number; limit: number; total: number; totalPages: number };
type ListQuery = {
  page: number;
  limit: number;
  sortBy: string;
  sortOrder: "asc" | "desc";
  search?: string;
  excludeDefault?: boolean;
};
type ListResponse<T> = ApiResponse<T[]> & { meta?: ListMeta };

export const settingsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getMyCompany: builder.query<ApiResponse<MyCompanyDetails>, void>({
      query: () => ({ url: "/companies/me" }),
    }),
    getMyCompanyFeatures: builder.query<
      ApiResponse<CompanyFeatureAccess>,
      void
    >({
      query: () => ({ url: "/companies/me/features" }),
    }),
    getMyAdminAccess: builder.query<ApiResponse<AdminAccess>, void>({
      query: () => ({ url: "/settings/me/access" }),
      providesTags: ["AdminAccess"],
    }),
    getSettingsSocieties: builder.query<
      ApiResponse<SettingsSociety[]>,
      string | void
    >({
      query: (companyId) => ({
        url: "/settings/societies",
        params: companyId ? { companyId } : {},
      }),
    }),
    getCompanies: builder.query<ListResponse<Company>, ListQuery | void>({
      query: (params) => ({ url: "/companies", params: params || undefined }),
      providesTags: ["Companies"],
    }),
    getPlatformPlans: builder.query<ListResponse<PlatformPlan>, ListQuery | void>({
      query: (params) => ({ url: "/companies/plans", params: params || undefined }),
      providesTags: ["CompanyPlans"],
    }),
    createPlatformPlan: builder.mutation<
      ApiResponse<PlatformPlan>,
      Omit<PlatformPlan, "_id">
    >({
      query: (body) => ({ url: "/companies/plans", method: "POST", body }),
      invalidatesTags: ["CompanyPlans", "AuditLogs"],
    }),
    updatePlatformPlan: builder.mutation<
      ApiResponse<PlatformPlan>,
      { id: string; body: Partial<Omit<PlatformPlan, "_id">> }
    >({
      query: ({ id, body }) => ({
        url: `/companies/plans/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["CompanyPlans", "Companies", "AdminAccess", "AuditLogs"],
    }),
    updateCompanySubscription: builder.mutation<
      ApiResponse<Company>,
      {
        id: string;
        planId: string | null;
        status: "TRIAL" | "ACTIVE" | "PAST_DUE" | "SUSPENDED" | "CANCELLED";
        paymentStatus: "UNPAID" | "PENDING" | "PAID" | "OVERDUE";
        startedAt?: string | null;
        renewalAt?: string | null;
        price?: number;
        notes?: string;
      }
    >({
      query: ({ id, ...body }) => ({
        url: `/companies/${id}/subscription`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["Companies", "PlatformOverview", "AuditLogs"],
    }),
    updateCompanyFeatures: builder.mutation<
      ApiResponse<Company>,
      { id: string; features: Partial<CompanyFeatures> }
    >({
      query: ({ id, features }) => ({
        url: `/companies/${id}/features`,
        method: "PATCH",
        body: { features },
      }),
      invalidatesTags: ["Companies", "AuditLogs"],
    }),
    updateCompanyBranding: builder.mutation<
      ApiResponse<Company>,
      { id: string; branding: Partial<CompanyBranding> }
    >({
      query: ({ id, branding }) => ({
        url: `/companies/${id}/branding`,
        method: "PATCH",
        body: branding,
      }),
      invalidatesTags: ["Companies", "AuditLogs"],
    }),
    getCompanyReports: builder.query<
      ApiResponse<{ from: string; to: string; rows: CompanyReportRow[] }>,
      { from: string; to: string; companyId?: string }
    >({
      query: (params) => ({ url: "/companies/reports", params }),
      providesTags: ["CompanyReports"],
    }),
    downloadCompanyReport: builder.query<
      string,
      { from: string; to: string; companyId?: string }
    >({
      query: (params) => ({
        url: "/companies/reports/export",
        params,
        responseHandler: "text",
      }),
    }),
    importCompanyData: builder.mutation<
      ApiResponse<CompanyDataImportResult>,
      {
        id: string;
        type: CompanyDataImportResult["type"];
        rows: Array<Record<string, string>>;
      }
    >({
      query: ({ id, type, rows }) => ({
        url: `/companies/${id}/imports/${type}`,
        method: "POST",
        body: { rows },
      }),
      invalidatesTags: ["Companies", "PlatformOverview", "AuditLogs"],
    }),
    createCompanySupportRequest: builder.mutation<
      ApiResponse<CompanySupportRequest>,
      CompanySupportRequestInput
    >({
      query: (body) => ({
        url: "/companies/support-requests",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Companies"],
    }),
    getMyCompanySupportRequests: builder.query<
      ApiResponse<CompanySupportRequest[] | CompanySupportRequestPage>,
      | {
          page: number;
          limit: number;
          sortBy: string;
          sortOrder: "asc" | "desc";
        }
      | void
    >({
      query: (params) => ({
        url: "/companies/support-requests/mine",
        params: params ?? {},
      }),
      providesTags: ["Companies"],
    }),
    closeMyCompanySupportRequest: builder.mutation<
      ApiResponse<CompanySupportRequest>,
      string
    >({
      query: (id) => ({
        url: `/companies/support-requests/mine/${id}/close`,
        method: "POST",
      }),
      invalidatesTags: ["Companies"],
    }),
    reopenMyCompanySupportRequest: builder.mutation<
      ApiResponse<CompanySupportRequest>,
      string
    >({
      query: (id) => ({
        url: `/companies/support-requests/mine/${id}/reopen`,
        method: "POST",
      }),
      invalidatesTags: ["Companies"],
    }),
    getCompanySupportRequests: builder.query<
      ApiResponse<CompanySupportRequest[] | CompanySupportRequestPage>,
      | {
          status?: CompanySupportRequest["status"];
          page?: number;
          limit?: number;
          sortBy?: string;
          sortOrder?: "asc" | "desc";
        }
      | void
    >({
      query: (params) => ({
        url: "/companies/support-requests",
        params: params || {},
      }),
      providesTags: ["Companies", "AuditLogs"],
    }),
    startCompanySupportSession: builder.mutation<
      ApiResponse<{
        id: string;
        token: string;
        expiresAt: string;
        requestedPage: Exclude<PermissionModule, "dashboard">;
        accessLevel: "VIEW" | "EDIT";
        company: { _id: string; name: string };
      }>,
      string
    >({
      query: (requestId) => ({
        url: `/companies/support-requests/${requestId}/session`,
        method: "POST",
      }),
      invalidatesTags: ["Companies", "AuditLogs"],
    }),
    resolveCompanySupportRequest: builder.mutation<
      ApiResponse<CompanySupportRequest>,
      string
    >({
      query: (id) => ({
        url: `/companies/support-requests/${id}/resolve`,
        method: "PATCH",
      }),
      invalidatesTags: ["Companies", "AuditLogs"],
    }),
    endCompanySupportSession: builder.mutation<ApiResponse<null>, void>({
      query: () => ({
        url: "/companies/support-sessions/exit",
        method: "POST",
      }),
      invalidatesTags: ["AuditLogs"],
    }),
    createDataDeletionRequest: builder.mutation<
      ApiResponse<DataDeletionRequest>,
      { targetType: DataDeletionTargetType; targetId: string; recordLabel: string; reason: string }
    >({
      query: (body) => ({
        url: "/companies/deletion-requests",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Companies", "AuditLogs"],
    }),
    getMyDataDeletionRequests: builder.query<
      ApiResponse<DataDeletionRequestPage>,
      { page?: number; limit?: number; status?: DataDeletionRequestStatus } | void
    >({
      query: (params) => ({
        url: "/companies/deletion-requests/mine",
        params: params ?? {},
      }),
      providesTags: ["Companies", "AuditLogs"],
    }),
    cancelMyDataDeletionRequest: builder.mutation<ApiResponse<DataDeletionRequest>, string>({
      query: (id) => ({
        url: `/companies/deletion-requests/mine/${id}/cancel`,
        method: "POST",
      }),
      invalidatesTags: ["Companies", "AuditLogs"],
    }),
    getDataDeletionRequests: builder.query<
      ApiResponse<DataDeletionRequestPage>,
      { page?: number; limit?: number; status?: DataDeletionRequestStatus; companyId?: string } | void
    >({
      query: (params) => ({
        url: "/companies/deletion-requests",
        params: params ?? {},
      }),
      providesTags: ["Companies", "AuditLogs"],
    }),
    approveDataDeletionRequest: builder.mutation<
      ApiResponse<DataDeletionRequest>,
      { id: string; reviewNote?: string; cascade?: boolean }
    >({
      query: ({ id, reviewNote, cascade }) => ({
        url: `/companies/deletion-requests/${id}/approve`,
        method: "PATCH",
        body: { reviewNote: reviewNote ?? "", cascade: cascade === true },
      }),
      invalidatesTags: ["Companies", "AuditLogs"],
    }),
    rejectDataDeletionRequest: builder.mutation<
      ApiResponse<DataDeletionRequest>,
      { id: string; reviewNote?: string }
    >({
      query: ({ id, reviewNote }) => ({
        url: `/companies/deletion-requests/${id}/reject`,
        method: "PATCH",
        body: { reviewNote: reviewNote ?? "" },
      }),
      invalidatesTags: ["Companies", "AuditLogs"],
    }),
    getPlatformOverview: builder.query<ApiResponse<PlatformOverview>, void>({
      query: () => ({ url: "/companies/overview" }),
      providesTags: ["PlatformOverview"],
    }),
    createCompany: builder.mutation<ApiResponse<Company>, CompanyInput>({
      query: (body) => ({ url: "/companies", method: "POST", body }),
      invalidatesTags: ["Companies", "PlatformOverview", "AuditLogs"],
    }),
    updateCompanyStatus: builder.mutation<
      ApiResponse<Company>,
      { id: string; status: Company["status"] }
    >({
      query: ({ id, status }) => ({
        url: `/companies/${id}/status`,
        method: "PATCH",
        body: { status },
      }),
      invalidatesTags: ["Companies", "PlatformOverview", "AuditLogs"],
    }),
    getPublicAppSettings: builder.query<ApiResponse<AppSettings>, string | void>({
      query: (societyId) => ({
        url: "/settings/public",
        params: societyId ? { societyId } : undefined,
      }),
    }),
    getAdminRoles: builder.query<ListResponse<AdminRole>, void>({
      query: () => ({ url: "/settings/roles" }),
      providesTags: ["AdminRoles"],
    }),
    createAdminRole: builder.mutation<
      ApiResponse<AdminRole>,
      Pick<AdminRole, "name" | "description" | "permissions">
    >({
      query: (body) => ({ url: "/settings/roles", method: "POST", body }),
      invalidatesTags: ["AdminRoles", "AuditLogs"],
    }),
    updateAdminRole: builder.mutation<
      ApiResponse<AdminRole>,
      {
        id: string;
        body: Partial<Pick<AdminRole, "name" | "description" | "permissions" | "isActive">>;
      }
    >({
      query: ({ id, body }) => ({
        url: `/settings/roles/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["AdminRoles", "AdminUsers", "AdminAccess", "AuditLogs"],
    }),
    deleteAdminRole: builder.mutation<ApiResponse<AdminRole>, string>({
      query: (id) => ({ url: `/settings/roles/${id}`, method: "DELETE" }),
      invalidatesTags: ["AdminRoles", "AuditLogs"],
    }),
    getAdminAccounts: builder.query<ListResponse<AdminAccount>, void>({
      query: () => ({ url: "/settings/admin-users" }),
      providesTags: ["AdminUsers"],
    }),
    getAdminAccountsPage: builder.query<
      ApiResponse<AdminAccountPage>,
      {
        page: number;
        limit: number;
        search?: string;
        sortBy: string;
        sortOrder: "asc" | "desc";
      }
    >({
      query: (params) => ({ url: "/settings/admin-users", params }),
      providesTags: ["AdminUsers"],
    }),
    updateAdminAccount: builder.mutation<
      ApiResponse<AdminAccount>,
      { id: string; body: AdminAccountUpdate }
    >({
      query: ({ id, body }) => ({
        url: `/settings/admin-users/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: ["AdminUsers", "AdminAccess", "PlatformOverview", "AuditLogs"],
    }),
    updateAdminStatus: builder.mutation<
      ApiResponse<AdminAccount>,
      { id: string; status: "ACTIVE" | "INACTIVE" }
    >({
      query: ({ id, status }) => ({
        url: `/settings/admin-users/${id}/status`,
        method: "PATCH",
        body: { status },
      }),
      invalidatesTags: ["AdminUsers", "PlatformOverview", "AuditLogs"],
    }),
    requestAdminPasswordReset: builder.mutation<ApiResponse<null>, string>({
      query: (id) => ({
        url: `/settings/admin-users/${id}/password-reset`,
        method: "POST",
      }),
      invalidatesTags: ["AuditLogs"],
    }),
    getAdminAuditLogs: builder.query<
      ApiResponse<AdminAuditLogPage>,
      {
        page?: number;
        limit?: number;
        companyId?: string;
        sortBy?: string;
        sortOrder?: "asc" | "desc";
      } | void
    >({
      query: (params) => ({ url: "/settings/audit-logs", params: params ?? {} }),
      providesTags: ["AuditLogs"],
    }),
    getUserActivityLogs: builder.query<
      ApiResponse<UserActivityLogPage>,
      {
        page?: number;
        limit?: number;
        role?: UserActivityLog["actorRole"];
        source?: UserActivityLog["source"];
        method?: UserActivityLog["method"];
        statusCode?: number;
        from?: string;
        to?: string;
        search?: string;
        companyId?: string;
        sortBy?: string;
        sortOrder?: "asc" | "desc";
      } | void
    >({
      query: (params) => ({ url: "/settings/activity-logs", params: params ?? {} }),
      providesTags: ["AuditLogs"],
    }),
    recordActivityPageView: builder.mutation<
      ApiResponse<null>,
      { path: string }
    >({
      query: (body) => ({
        url: "/activity/page-view",
        method: "POST",
        body,
      }),
    }),
    assignAdminRole: builder.mutation<
      ApiResponse<AdminAccount>,
      {
        id: string;
        adminRoleId: string;
        companyId: string;
      }
    >({
      query: ({ id, adminRoleId, companyId }) => ({
        url: `/settings/admin-users/${id}/role`,
        method: "PATCH",
        body: {
          adminRoleId,
          companyId,
        },
      }),
      invalidatesTags: ["AdminUsers", "AdminAccess", "PlatformOverview", "AuditLogs"],
    }),
    getAppConfiguration: builder.query<
      ApiResponse<AppConfiguration>,
      string | void
    >({
      query: (societyId) => ({
        url: "/settings/config",
        params: societyId ? { societyId } : {},
      }),
      providesTags: ["AppSettings"],
    }),
    updateAppConfiguration: builder.mutation<
      ApiResponse<AppConfiguration>,
      { societyId?: string; settings: AppSettings }
    >({
      query: (body) => ({ url: "/settings/config", method: "PATCH", body }),
      invalidatesTags: ["AppSettings"],
    }),
    resetSocietyConfiguration: builder.mutation<
      ApiResponse<AppConfiguration>,
      string
    >({
      query: (societyId) => ({
        url: "/settings/config",
        method: "DELETE",
        params: { societyId },
      }),
      invalidatesTags: ["AppSettings"],
    }),
  }),
});

export const {
  useGetMyCompanyQuery,
  useGetMyCompanyFeaturesQuery,
  useGetMyAdminAccessQuery,
  useGetSettingsSocietiesQuery,
  useGetCompaniesQuery,
  useGetPlatformPlansQuery,
  useCreatePlatformPlanMutation,
  useUpdatePlatformPlanMutation,
  useUpdateCompanySubscriptionMutation,
  useUpdateCompanyFeaturesMutation,
  useUpdateCompanyBrandingMutation,
  useGetCompanyReportsQuery,
  useLazyGetCompanyReportsQuery,
  useLazyDownloadCompanyReportQuery,
  useImportCompanyDataMutation,
  useStartCompanySupportSessionMutation,
  useCreateCompanySupportRequestMutation,
  useGetMyCompanySupportRequestsQuery,
  useCloseMyCompanySupportRequestMutation,
  useReopenMyCompanySupportRequestMutation,
  useGetCompanySupportRequestsQuery,
  useResolveCompanySupportRequestMutation,
  useEndCompanySupportSessionMutation,
  useCreateDataDeletionRequestMutation,
  useGetMyDataDeletionRequestsQuery,
  useCancelMyDataDeletionRequestMutation,
  useGetDataDeletionRequestsQuery,
  useApproveDataDeletionRequestMutation,
  useRejectDataDeletionRequestMutation,
  useGetPlatformOverviewQuery,
  useCreateCompanyMutation,
  useUpdateCompanyStatusMutation,
  useGetPublicAppSettingsQuery,
  useGetAdminRolesQuery,
  useCreateAdminRoleMutation,
  useUpdateAdminRoleMutation,
  useDeleteAdminRoleMutation,
  useGetAdminAccountsQuery,
  useGetAdminAccountsPageQuery,
  useUpdateAdminAccountMutation,
  useUpdateAdminStatusMutation,
  useRequestAdminPasswordResetMutation,
  useGetAdminAuditLogsQuery,
  useGetUserActivityLogsQuery,
  useRecordActivityPageViewMutation,
  useAssignAdminRoleMutation,
  useGetAppConfigurationQuery,
  useUpdateAppConfigurationMutation,
  useResetSocietyConfigurationMutation,
} = settingsApi;
