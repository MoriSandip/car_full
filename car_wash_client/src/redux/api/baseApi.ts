import {
  BaseQueryFn,
  FetchArgs,
  FetchBaseQueryError,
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

const configuredApiBaseUrl = import.meta.env.VITE_API_BASE_URL?.trim();
export const API_BASE_URL = configuredApiBaseUrl
  ? configuredApiBaseUrl.replace(/\/+$/, "")
  : "/api/v1";
export const isDirectApiTunnel = Boolean(configuredApiBaseUrl);
export const SUPPORT_SESSION_STORAGE_KEY = "carwash-support-session";
const CLIENT_DEVICE_ID_STORAGE_KEY = "carwash-client-device-id";

const getClientDeviceId = () => {
  if (typeof window === "undefined") return undefined;

  const storedDeviceId = window.localStorage.getItem(
    CLIENT_DEVICE_ID_STORAGE_KEY,
  );
  if (storedDeviceId) return storedDeviceId;

  const deviceId = window.crypto.randomUUID();
  window.localStorage.setItem(CLIENT_DEVICE_ID_STORAGE_KEY, deviceId);
  return deviceId;
};

const isCompanyFeatureDisabledError = (value: unknown) =>
  typeof value === "object" &&
  value !== null &&
  "message" in value &&
  typeof value.message === "string" &&
  /^The [\w-]+ module is disabled for this company\.$/i.test(value.message);

const supportAuthExemptEndpoints = new Set([
  "login",
  "superAdminBootstrapStatus",
  "superAdminLogin",
  "registerSuperAdmin",
  "logoutSuperAdminSession",
  "requestLoginOtp",
  "resendLoginOtp",
  "verifyLoginOtp",
  "forgotPassword",
  "resendPasswordOtp",
  "verifyPasswordOtp",
  "resetPassword",
  "workerLogin",
  "customerLogin",
]);

const baseQuery = fetchBaseQuery({
  baseUrl: API_BASE_URL,
  prepareHeaders: (headers, { getState, endpoint }) => {
    const auth = (getState() as RootState).auth;
    const token = auth.token;
    const supportAuthExempt = supportAuthExemptEndpoints.has(endpoint);

    if (token) {
      headers.set("authorization", `Bearer ${token}`);
    }
    headers.set("x-client-platform", "web");
    if (supportAuthExempt) {
      const deviceId = getClientDeviceId();
      if (deviceId) headers.set("x-client-device-id", deviceId);
    }
    if (isDirectApiTunnel) {
      headers.set("ngrok-skip-browser-warning", "true");
    }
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
  FetchArgs | string,
  unknown,
  FetchBaseQueryError
> = async (args, api, extraOptions) => {
  if (api.type === "mutation" && requiresApiConfirmation(api.endpoint)) {
    const confirmed = await requestApiConfirmation(api.endpoint);
    if (!confirmed) {
      return {
        error: {
          status: "CUSTOM_ERROR",
          error: "ACTION_CANCELLED",
          data: { code: "ACTION_CANCELLED", message: "Action cancelled." },
        },
      };
    }
  }

  const requestUrl = typeof args === "string" ? args : args?.url;
  if (typeof requestUrl !== "string") {
    return {
      error: {
        status: "CUSTOM_ERROR",
        error: "REQUEST_URL_MISSING",
        data: { message: "The API request URL is missing." },
      },
    };
  }

  const isActivityPageView = requestUrl === "/activity/page-view";
  const finishRequest = isActivityPageView ? () => {} : beginApiRequest();
  let result;
  try {
    result = await baseQuery(args, api, extraOptions);

    if (result?.error?.status === 404) {
      const errorMessage = (result.error.data as { message: string }).message;
      toast.error(errorMessage);
    }
    if (result?.error?.status === 403) {
      const errorMessage =
        typeof result.error.data === "object" &&
        result.error.data !== null &&
        "message" in result.error.data
          ? String((result.error.data as { message?: string }).message ?? "")
          : "";
      if (
        typeof window !== "undefined" &&
        /support session/i.test(errorMessage)
      ) {
        window.sessionStorage.removeItem(SUPPORT_SESSION_STORAGE_KEY);
      }
      if (!isCompanyFeatureDisabledError(result.error.data)) {
        const errorMessage = (result.error.data as { message: string }).message;
        toast.error(errorMessage);
      }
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
  tagTypes: [
    "booking",
    "service",
    "services",
    "user",
    "Slot",
    "car",
    "society",
    "flat",
    "membership",
    "WashService",
    "ComplimentaryWashService",
    "Booking",
    "BookingNew",
    "Worker",
    "Customer",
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
    "Notifications",
  ],
  endpoints: () => ({}),
});
