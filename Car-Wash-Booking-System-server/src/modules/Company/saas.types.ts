export const companyFeatureKeys = [
  "bookings",
  "customers",
  "societies",
  "workers",
  "inventory",
  "offers",
  "reports",
  "memberships",
  "payments",
  "support",
  "attendance",
  "locationBasedAttendance",
  "complaints",
  "payroll",
  "leaveManagement",
  "employeeManagement",
  "adminReports",
  "adminSettings",
  "automaticTaskAssignment",
  "taskRescheduling",
  "dataImportExport",
  "customerCarQr",
  "workerCarScan",
] as const;

export type CompanyFeature = (typeof companyFeatureKeys)[number];
export type CompanyFeatures = Record<CompanyFeature, boolean>;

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

export type SubscriptionStatus =
  | "UNASSIGNED"
  | "TRIAL"
  | "ACTIVE"
  | "PAST_DUE"
  | "SUSPENDED"
  | "CANCELLED";

export type SubscriptionPaymentStatus =
  | "UNPAID"
  | "PENDING"
  | "PAID"
  | "OVERDUE";

export const defaultCompanyFeatures = (): CompanyFeatures => ({
  bookings: true,
  customers: true,
  societies: true,
  workers: true,
  inventory: true,
  offers: true,
  reports: true,
  memberships: true,
  payments: true,
  support: true,
  attendance: true,
  locationBasedAttendance: true,
  complaints: true,
  payroll: true,
  leaveManagement: true,
  employeeManagement: true,
  adminReports: true,
  adminSettings: true,
  automaticTaskAssignment: true,
  taskRescheduling: true,
  dataImportExport: true,
  customerCarQr: true,
  workerCarScan: true,
});

export const isCarQrWorkflowEnabled = (
  features?: Partial<CompanyFeatures> | null,
) =>
  features?.customerCarQr !== false && features?.workerCarScan !== false;

export const restrictCompanyFeaturesToPlan = (
  features: Partial<CompanyFeatures>,
  planFeatures: Partial<CompanyFeatures>,
): CompanyFeatures =>
  Object.fromEntries(
    companyFeatureKeys.map((key) => [
      key,
      features[key] !== false && planFeatures[key] === true,
    ]),
  ) as CompanyFeatures;
