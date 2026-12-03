/* eslint-disable @typescript-eslint/no-explicit-any */
import {
  BaseQueryApi,
  BaseQueryFn,
  DefinitionType,
  FetchArgs,
  createApi,
  fetchBaseQuery,
} from "@reduxjs/toolkit/query/react";
import { logout } from "../features/auth/authSlice";
import { toast } from "sonner";
import { RootState } from "../store";
import {
  beginApiRequest,
  requiresApiConfirmation,
  requestApiConfirmation,
} from "./requestUi";

export const API_BASE_URL = "/api/v1";
export const SUPPORT_SESSION_STORAGE_KEY = "carwash-support-session";

const supportAuthExemptPaths = new Set([
  "/auth/login",
  "/auth/super-admin/bootstrap-status",
  "/auth/super-admin/login",
  "/auth/super-admin/register",
  "/auth/super-admin/logout",
  "/auth/otp/request",
  "/auth/otp/verify",
  "/auth/password/forgot",
  "/auth/password/reset",
  "/workers/login",
  "/customers/login",
]);

const baseQuery = fetchBaseQuery({
  baseUrl: API_BASE_URL,
  prepareHeaders: (headers, { getState, arg }) => {
    const auth = (getState() as RootState).auth;
    const token = auth.token;
    const requestUrl = typeof arg === "string" ? arg : arg.url;
    const path = requestUrl.split("?")[0].replace(/^\/api\/v\d+/, "");
    const supportAuthExempt = supportAuthExemptPaths.has(path);

    if (token) {
      headers.set("authorization", `Bearer ${token}`);
    }
    headers.set("x-client-platform", "web");
    if (
      auth.user?.role === "superadmin" &&
      !supportAuthExempt &&
      typeof window !== "undefined"
    ) {
      const supportSession = window.sessionStorage.getItem(
        SUPPORT_SESSION_STORAGE_KEY,
      );
      if (supportSession) headers.set("x-support-session", supportSession);
    }

    return headers;
  },
});

const baseQueryWithSessionExpiry: BaseQueryFn<
  FetchArgs,
  BaseQueryApi,
  DefinitionType
> = async (args, api, extraOptions): Promise<any> => {
  if (api.type === "mutation" && requiresApiConfirmation(api.endpoint)) {
    const confirmed = await requestApiConfirmation(api.endpoint);
    if (!confirmed) {
      return {
        error: {
          status: "CUSTOM_ERROR",
          error: "ACTION_CANCELLED",
          data: {code: "ACTION_CANCELLED", message: "Action cancelled."},
        },
      };
    }
  }

  const isActivityPageView = args.url === "/activity/page-view";
  const finishRequest = isActivityPageView ? () => {} : beginApiRequest();
  let result;
  try {
    result = await baseQuery(args, api, extraOptions);

    if (result?.error?.status === 404) {
      const errorMessage = (result.error.data as { message: string }).message;
      toast.error(errorMessage);
    }
    if (result?.error?.status === 403) {
      const errorMessage = (result.error.data as { message: string }).message;
      toast.error(errorMessage);
    }
    if (result?.error?.status === 401) {
      if (typeof window !== "undefined") {
        window.sessionStorage.removeItem(SUPPORT_SESSION_STORAGE_KEY);
      }
      api.dispatch(logout());
    }
    return result;
  } finally {
    finishRequest();
  }
};

export const baseApi = createApi({
  reducerPath: "baseApi",
  baseQuery: baseQueryWithSessionExpiry,
  tagTypes: ["booking", "service", "services", "user", "Slot", "car",
    "society",
    "flat",
    "membership",
    "WashService",
    "Booking",
    "BookingNew",
    "Worker",
    'Customer',
    "plan",
    "Offer",
    "Attendance",
    "WorkerShifts",
    "PaymentTransactions",
    "Wallet",
    "Leave",
    "Payroll",
    "Reports",
    "Inventory",
    "Complaints",
    "AdminAccess",
    "AdminRoles",
    "AdminUsers",
    "AppSettings",
    "Companies",
    "PlatformOverview",
    "AuditLogs",
    "SuperAdminSessions",
    "CompanyPlans",
    "CompanyReports",
  ],
  endpoints: () => ({}),
});
