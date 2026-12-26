export const companyFeatureKeys = [
  "bookings",
  "customers",
  "userManagement",
  "societies",
  "workers",
  "inventory",
  "offers",
  "announcements",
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
  userManagement: false,
  societies: true,
  workers: true,
  inventory: false,
  offers: false,
  announcements: true,
  reports: false,
  memberships: true,
  payments: true,
  support: false,
  attendance: true,
  locationBasedAttendance: true,
  complaints: false,
  payroll: false,
  leaveManagement: false,
  employeeManagement: true,
  adminReports: false,
  adminSettings: false,
  automaticTaskAssignment: false,
  taskRescheduling: false,
  dataImportExport: false,
  customerCarQr: false,
  workerCarScan: false,
});

export const companyFeaturesWithDefaults = (
  features?: Partial<CompanyFeatures> | null,
): CompanyFeatures => ({
  ...defaultCompanyFeatures(),
  ...features,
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
