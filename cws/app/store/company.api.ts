import {api} from './api';

export type CompanyFeatures = {
  bookings: boolean;
  customers: boolean;
  userManagement: boolean;
  societies: boolean;
  workers: boolean;
  inventory: boolean;
  offers: boolean;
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

type CompanyFeatureAccess = {
  features: CompanyFeatures;
};

export type MyCompanyDetails = {
  _id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state?: string;
  pincode?: string;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt?: string;
};

type ApiResponse<T> = {
  success: boolean;
  data: T;
};

export const companyApi = api.injectEndpoints({
  endpoints: builder => ({
    getMyCompanyDetails: builder.query<
      ApiResponse<MyCompanyDetails>,
      void
    >({
      query: () => ({url: '/companies/me'}),
    }),
    getMyCompanyFeatures: builder.query<
      ApiResponse<CompanyFeatureAccess>,
      void
    >({
      query: () => ({url: '/companies/me/features'}),
    }),
  }),
});

export const {
  useGetMyCompanyDetailsQuery,
  useGetMyCompanyFeaturesQuery,
} = companyApi;
