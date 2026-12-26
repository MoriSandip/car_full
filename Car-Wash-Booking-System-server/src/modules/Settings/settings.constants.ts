import type { CompanyFeature } from "../Company/saas.types";

export const ADMIN_PERMISSION_MODULES = [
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

export type AdminPermissionModule =
  (typeof ADMIN_PERMISSION_MODULES)[number];

export const SUPPORTABLE_ADMIN_PAGES = [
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
  "reports",
  "inventory",
  "support",
  "users",
  "settings",
] as const satisfies readonly Exclude<AdminPermissionModule, "dashboard">[];

export type ModulePermission = {
  view: boolean;
  manage: boolean;
};

export type AdminPermissions = Record<
  AdminPermissionModule,
  ModulePermission
>;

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

export const DEFAULT_APP_SETTINGS: AppSettings = {
  general: {
    appName: "Car Wash",
    supportEmail: "",
    supportPhone: "",
  },
  booking: {
    allowSameDayBookings: true,
    maxAdvanceDays: 3650,
    cancellationCutoffHours: 0,
    reschedulingCutoffHours: 0,
  },
  operations: {
    businessHours: Array.from({ length: 7 }, (_, dayOfWeek) => ({
      dayOfWeek,
      isOpen: true,
      opensAt: "10:00",
      closesAt: "17:00",
      secondShift: null,
    })),
    holidays: [],
    bookingSuspended: false,
    suspensionReason: "",
    weatherPause: false,
    weatherMessage: "",
    waterAvailable: true,
    equipmentAvailable: true,
    servicePriceOverrides: [],
  },
};

export const emptyAdminPermissions = (): AdminPermissions =>
  Object.fromEntries(
    ADMIN_PERMISSION_MODULES.map((module) => [
      module,
      { view: false, manage: false },
    ]),
  ) as AdminPermissions;

export const supportModeAdminPermissions = (
  requestedPage: (typeof SUPPORTABLE_ADMIN_PAGES)[number],
  editAllowed: boolean,
): AdminPermissions => {
  const permissions = emptyAdminPermissions();
  permissions.dashboard.view = true;
  for (const page of SUPPORTABLE_ADMIN_PAGES) {
    permissions[page] = {
      view: true,
      manage: page === requestedPage && editAllowed,
    };
  }
  return permissions;
};

export const superAdminPermissions = (): AdminPermissions =>
  emptyAdminPermissions();

const routeModules: Array<[string, AdminPermissionModule]> = [
  ["/activity", "dashboard"],
  ["/bookings/stats", "dashboard"],
  ["/workers/stats", "dashboard"],
  ["/societies", "societies"],
  ["/flats", "flats"],
  ["/cars", "cars"],
  ["/customers", "customers"],
  ["/bookings", "bookings"],
  ["/services", "services"],
  ["/slots", "services"],
  ["/wash-services", "services"],
  ["/complimentary-wash-services", "services"],
  ["/plans", "memberships"],
  ["/memberships", "memberships"],
  ["/offers", "offers"],
  ["/notifications/announcements", "announcements"],
  ["/payment", "payments"],
  ["/reports", "reports"],
  ["/inventory", "inventory"],
  ["/complaints", "support"],
  ["/user", "users"],
  ["/uploads", "users"],
  ["/workers/attendance", "attendancePayroll"],
  ["/workers/leaves", "attendancePayroll"],
  ["/workers/payroll", "attendancePayroll"],
  ["/workers", "workers"],
  ["/companies/support-requests", "support"],
  ["/companies/deletion-requests", "settings"],
  ["/settings", "settings"],
];

export const adminPermissionForPath = (
  originalUrl: string,
): AdminPermissionModule | undefined => {
  const path = originalUrl.split("?")[0].replace(/^\/api\/v\d+/, "");
  const match = routeModules.find(
    ([prefix]) => path === prefix || path.startsWith(`${prefix}/`),
  );
  return match?.[1];
};

export const adminPermissionsForPath = (
  originalUrl: string,
  method?: string,
): AdminPermissionModule[] => {
  const path = originalUrl.split("?")[0].replace(/^\/api\/v\d+/, "");
  if (method === "GET" && path === "/workers/stats") {
    return ["dashboard", "workers"];
  }
  const module = adminPermissionForPath(originalUrl);
  return module ? [module] : [];
};

export const isSupportPageRequestAllowed = (
  requestedPage: AdminPermissionModule,
  accessLevel: "VIEW" | "EDIT",
  method: string,
  originalUrl: string,
) => {
  const path = originalUrl.split("?")[0].replace(/^\/api\/v\d+/, "");
  if (method === "GET" && path === "/settings/me/access") return true;
  if (method === "POST" && path === "/uploads/images") {
    return accessLevel === "EDIT";
  }
  const module = adminPermissionForPath(path);
  if (!module) return false;
  if (["GET", "HEAD", "OPTIONS"].includes(method)) return true;
  return accessLevel === "EDIT" && module === requestedPage;
};

const companyFeatureRoutes: Array<[string, CompanyFeature]> = [
  ["/bookings", "bookings"],
  ["/workers/dashboard", "bookings"],
  ["/workers/assigned-bookings", "bookings"],
  ["/workers/shifts", "workers"],
  ["/services/slots", "bookings"],
  ["/slots", "bookings"],
  ["/services", "bookings"],
  ["/wash-services", "bookings"],
  ["/complimentary-wash-services", "bookings"],
  ["/complimentary-wash-services", "memberships"],
  ["/societies", "societies"],
  ["/settings/societies", "societies"],
  ["/flats", "societies"],
  ["/cars", "societies"],
  ["/workers/cash-transactions", "payments"],
  ["/payment", "payments"],
  ["/plans", "memberships"],
  ["/memberships", "memberships"],
  ["/workers", "workers"],
  ["/workers/attendance", "attendance"],
  ["/workers/leaves", "leaveManagement"],
  ["/workers/payroll", "payroll"],
  ["/user", "userManagement"],
  ["/inventory", "inventory"],
  ["/offers", "offers"],
  ["/notifications/announcements", "announcements"],
  ["/reports", "reports"],
  ["/reports", "adminReports"],
  ["/companies/reports", "reports"],
  ["/companies/reports", "adminReports"],
  ["/companies/reports/export", "dataImportExport"],
  ["/settings", "adminSettings"],
  ["/companies/support-requests", "support"],
  ["/companies/deletion-requests", "adminSettings"],
  ["/complaints", "support"],
  ["/complaints", "complaints"],
  ["/bookings/auto-assign", "automaticTaskAssignment"],
];

export const companyFeaturesForPath = (
  originalUrl: string,
  method?: string,
  body?: unknown,
  role?: string,
): CompanyFeature[] => {
  const path = originalUrl.split("?")[0].replace(/^\/api\/v\d+/, "");
  if (path === "/workers/me") return [];
  const features = companyFeatureRoutes
    .filter(
      ([prefix]) => path === prefix || path.startsWith(`${prefix}/`),
    )
    .map(([, feature]) => feature)
    .filter((feature, index, features) => features.indexOf(feature) === index);
  if (path === "/customers/me") {
    features.push("customers");
  }
  if (
    path === "/customers" ||
    (/^\/customers\/[^/]+$/.test(path) &&
      !["/customers/me", "/customers/register", "/customers/login"].includes(path))
  ) {
    features.push("customers");
  }
  if (/^\/cars\/[^/]+\/qr$/.test(path)) {
    features.push("customerCarQr", "workerCarScan");
  }
  if (/^\/workers\/assigned-bookings\/[^/]+\/verify-vehicle$/.test(path)) {
    features.push("workerCarScan");
  }
  if (
    path === "/workers" ||
    path === "/workers/stats" ||
    /^\/workers\/[a-f\d]{24}(?:\/verification)?$/i.test(path)
  ) {
    features.push("employeeManagement");
  }
  if (
    role === "admin" &&
    (method === "PATCH" || method === "PUT") &&
    path.startsWith("/bookings/") &&
    typeof body === "object" &&
    body !== null &&
    ("bookingDate" in body || "bookingTime" in body)
  ) {
    features.push("taskRescheduling");
  }
  if (path === "/settings/me/access") {
    return features.filter((feature) => feature !== "adminSettings");
  }
  return [...new Set(features)];
};

export const isCompanySupportRequestAdminEndpoint = (
  method: string,
  path: string,
) =>
  (method === "POST" && path === "/companies/support-requests") ||
  (method === "GET" && path === "/companies/support-requests/mine") ||
  (method === "POST" &&
    /^\/companies\/support-requests\/mine\/[^/]+\/(?:close|reopen)$/.test(path));

export const isDataDeletionRequestAdminEndpoint = (
  method: string,
  path: string,
) =>
  (method === "POST" && path === "/companies/deletion-requests") ||
  (method === "GET" && path === "/companies/deletion-requests/mine") ||
  (method === "POST" &&
    /^\/companies\/deletion-requests\/mine\/[^/]+\/cancel$/.test(path));

export const isCompanySelfServiceEndpoint = (
  method: string,
  originalUrl: string,
) => {
  const path = originalUrl.split("?")[0].replace(/^\/api\/v\d+/, "");
  return (
    method === "GET" &&
    ["/companies/me", "/companies/me/features"].includes(path)
  );
};

export const isSuperAdminOnlyRequest = (
  method: string,
  originalUrl: string,
  body: unknown,
) => {
  const path = originalUrl.split("?")[0].replace(/^\/api\/v\d+/, "");
  if (isCompanySelfServiceEndpoint(method, path)) return false;
  if (path.startsWith("/companies/support-requests")) {
    return !isCompanySupportRequestAdminEndpoint(method, path);
  }
  if (path.startsWith("/companies/deletion-requests")) {
    return !isDataDeletionRequestAdminEndpoint(method, path);
  }
  if (
    path === "/auth/super-admin/logout" ||
    path === "/auth/super-admin/sessions" ||
    path.startsWith("/auth/super-admin/sessions/") ||
    path === "/auth/signup" ||
    path === "/settings/roles" ||
    path.startsWith("/settings/roles/") ||
    path === "/settings/admin-users" ||
    path.startsWith("/settings/admin-users/") ||
    path === "/settings/audit-logs" ||
    path === "/settings/activity-logs" ||
    path === "/companies" ||
    path.startsWith("/companies/")
  ) {
    return true;
  }
  if (path.startsWith("/user/") && method === "PATCH") {
    return (
      typeof body === "object" &&
      body !== null &&
      ("role" in body || "userStatus" in body)
    );
  }
  return false;
};

export const isSuperAdminPlatformRequest = (
  method: string,
  originalUrl: string,
  body: unknown,
) => {
  const path = originalUrl.split("?")[0].replace(/^\/api\/v\d+/, "");
  if (isSuperAdminOnlyRequest(method, originalUrl, body)) return true;
  return (
    (method === "POST" && path === "/activity/page-view") ||
    (method === "GET" && path === "/settings/me/access") ||
    (method === "GET" && path === "/settings/societies") ||
    (method === "GET" && path === "/settings/activity-logs")
  );
};
