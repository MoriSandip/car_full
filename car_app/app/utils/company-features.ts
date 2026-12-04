import type {CompanyFeatures} from '../store/company.api';

const routeFeatures: Partial<Record<string, (keyof CompanyFeatures)[]>> = {
  CustomerMain: ['bookings'],
  CustomerDashboard: ['bookings'],
  CustomerBooking: ['bookings'],
  CustomerBookings: ['bookings'],
  CustomerStatus: ['bookings'],
  CustomerMemberships: ['memberships'],
  CustomerSociety: ['societies'],
  CustomerFlat: ['societies'],
  CustomerCar: ['societies'],
  CustomerTransactions: ['payments'],
  CustomerWallet: ['payments'],
  CustomerSupport: ['support'],
  WorkerMain: ['bookings', 'workers'],
  WorkerDashboard: ['bookings', 'workers'],
  WorkerJobs: ['bookings', 'workers'],
  WorkerAttendance: ['workers'],
  WorkerAttendanceReport: ['workers'],
  WorkerCashTransactions: ['workers', 'payments'],
  WorkerLeavePayroll: ['workers'],
};

export const routeCompanyFeatures = (routeName: string) =>
  routeFeatures[routeName] ?? [];

export const isCompanyRouteEnabled = (
  features: CompanyFeatures,
  routeName: string,
) => routeCompanyFeatures(routeName).every(feature => features[feature]);
