import type { CompanyFeatures } from "@/redux/features/settings/settingsApi";

export type CompanyFeatureKey = keyof CompanyFeatures;

const routeFeatures: Array<[string, CompanyFeatureKey[]]> = [
  ["/customer", ["bookings"]],
  ["/dashboard/customers", ["customers"]],
  ["/dashboard/alluser", ["userManagement"]],
  ["/customer/profile", ["customers"]],
  ["/dashboard/bookings", ["bookings"]],
  ["/dashboard/bookings/membership-wash", ["memberships"]],
  ["/dashboard/bookings/complimentary", ["memberships"]],
  ["/dashboard/bookingsnew", ["bookings"]],
  ["/dashboard/booking", ["bookings"]],
  ["/dashboard/booking-assignment", ["bookings"]],
  ["/dashboard/wash-services", ["bookings"]],
  ["/dashboard/free-wash-services", ["bookings", "memberships"]],
  ["/dashboard/addservice", ["bookings"]],
  ["/dashboard/allservice", ["bookings"]],
  ["/dashboard/editservice", ["bookings"]],
  ["/dashboard/slots", ["bookings"]],
  ["/dashboard/society", ["societies"]],
  ["/dashboard/flat", ["societies"]],
  ["/dashboard/car", ["societies"]],
  ["/dashboard/workers/shifts", ["workers"]],
  ["/dashboard/workers", ["workers"]],
  ["/dashboard/attendance", ["workers"]],
  ["/dashboard/attendance", ["attendance"]],
  ["/dashboard/leave-payroll", ["workers"]],
  ["/dashboard/leave-payroll", ["leaveManagement"]],
  ["/dashboard/pause-tasks", ["workers", "leaveManagement"]],
  ["/dashboard/leave-payroll/payroll", ["workers", "payroll"]],
  ["/dashboard/inventory", ["inventory"]],
  ["/dashboard/offers", ["offers"]],
  ["/dashboard/announcements", ["announcements"]],
  ["/dashboard/reports", ["reports", "adminReports"]],
  ["/dashboard/settings", ["adminSettings"]],
  ["/dashboard/deletion-requests", ["adminSettings"]],
  ["/dashboard/support", ["support", "complaints"]],
  ["/dashboard/workers", ["employeeManagement"]],
  ["/dashboard/memberships", ["memberships"]],
  ["/dashboard/plan", ["memberships"]],
  ["/dashboard/payments", ["payments"]],
  ["/dashboard/cash-collections", ["payments"]],
  ["/dashboard/support", ["support"]],
  ["/dashboard/platform-support", ["support"]],
  ["/dashboard/companies/reports/export", ["dataImportExport"]],
  ["/customer/book-service", ["bookings"]],
  ["/customer/bookings", ["bookings"]],
  ["/customer/schedule-requests", ["bookings"]],
  ["/customer/bookings/membership-wash", ["memberships"]],
  ["/customer/status", ["bookings"]],
  ["/customer/memberships", ["memberships"]],
  ["/customer/transactions", ["payments"]],
  ["/customer/wallet", ["payments"]],
  ["/customer/support", ["support"]],
  ["/customer/support", ["complaints"]],
  ["/customer/society", ["societies"]],
  ["/customer/flat", ["societies"]],
  ["/customer/car", ["societies"]],
  ["/worker", ["workers", "bookings"]],
  ["/bookings", ["workers", "bookings"]],
  ["/worker/attendance", ["workers", "attendance"]],
  ["/worker/leave-payroll", ["workers", "leaveManagement"]],
  ["/worker/pause-tasks", ["workers", "leaveManagement"]],
  ["/worker/cash-transactions", ["workers", "payments"]],
];

const normalizePath = (path: string) =>
  path.split("?")[0].replace(/\/+$/, "").toLowerCase() || "/";

const matchesPath = (path: string, prefix: string) =>
  path === prefix.toLowerCase() ||
  path.startsWith(`${prefix.toLowerCase()}/`);

export const companyFeaturesForRoute = (pathname: string) => {
  const path = normalizePath(pathname);
  return [
    ...new Set(
      routeFeatures
        .filter(([prefix]) =>
          ["/worker", "/customer", "/dashboard/workers", "/dashboard/leave-payroll"].includes(
            prefix.toLowerCase(),
          )
            ? path === prefix.toLowerCase()
            : matchesPath(path, prefix),
        )
        .flatMap(([, features]) => features),
    ),
  ];
};

export const hasDisabledCompanyFeature = (
  features: CompanyFeatures | null | undefined,
  pathname: string,
) =>
  companyFeaturesForRoute(pathname).some(
    (feature) => features?.[feature] === false,
  );
