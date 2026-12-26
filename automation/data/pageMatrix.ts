export type Role = "superadmin" | "admin" | "worker" | "customer";

export type PageEntry = {
  role: Role;
  name: string;
  path: string;
  tag: `@${Role}`;
};

export const adminPages: PageEntry[] = [
  { role: "admin", name: "Dashboard", path: "/dashboard", tag: "@admin" },
  { role: "admin", name: "Legacy add service", path: "/dashboard/addService", tag: "@admin" },
  { role: "admin", name: "Legacy all services", path: "/dashboard/allService", tag: "@admin" },
  { role: "admin", name: "Company", path: "/dashboard/company", tag: "@admin" },
  { role: "admin", name: "Societies", path: "/dashboard/society", tag: "@admin" },
  { role: "admin", name: "Flats", path: "/dashboard/flat", tag: "@admin" },
  { role: "admin", name: "Cars", path: "/dashboard/car", tag: "@admin" },
  { role: "admin", name: "Customers", path: "/dashboard/customers", tag: "@admin" },
  { role: "admin", name: "All users", path: "/dashboard/allUser", tag: "@admin" },
  { role: "admin", name: "Membership plans", path: "/dashboard/plan", tag: "@admin" },
  { role: "admin", name: "Memberships", path: "/dashboard/memberships", tag: "@admin" },
  { role: "admin", name: "Offers", path: "/dashboard/offers", tag: "@admin" },
  { role: "admin", name: "Wash services", path: "/dashboard/wash-services", tag: "@admin" },
  { role: "admin", name: "Bookings", path: "/dashboard/bookingsNew", tag: "@admin" },
  { role: "admin", name: "Schedule shift", path: "/dashboard/workers/shifts?view=schedule", tag: "@admin" },
  { role: "admin", name: "Scheduled shifts", path: "/dashboard/workers/shifts?view=shifts", tag: "@admin" },
  { role: "admin", name: "Workers", path: "/dashboard/workers", tag: "@admin" },
  { role: "admin", name: "Attendance", path: "/dashboard/attendance", tag: "@admin" },
  { role: "admin", name: "Booking assignment", path: "/dashboard/booking-assignment", tag: "@admin" },
  { role: "admin", name: "Leave requests", path: "/dashboard/leave-payroll", tag: "@admin" },
  { role: "admin", name: "Payroll", path: "/dashboard/leave-payroll/payroll", tag: "@admin" },
  { role: "admin", name: "Payments", path: "/dashboard/payments", tag: "@admin" },
  { role: "admin", name: "Cash collections", path: "/dashboard/cash-collections", tag: "@admin" },
  { role: "admin", name: "Reports", path: "/dashboard/reports", tag: "@admin" },
  { role: "admin", name: "Inventory", path: "/dashboard/inventory", tag: "@admin" },
  { role: "admin", name: "Complaints", path: "/dashboard/support", tag: "@admin" },
  { role: "admin", name: "Platform support", path: "/dashboard/platform-support", tag: "@admin" },
  { role: "admin", name: "Settings", path: "/dashboard/settings", tag: "@admin" },
];

export const superAdminPages: PageEntry[] = [
  { role: "superadmin", name: "Super Admin dashboard", path: "/dashboard/super-admin", tag: "@superadmin" },
  { role: "superadmin", name: "Companies", path: "/dashboard/super-admin/companies", tag: "@superadmin" },
  { role: "superadmin", name: "Administrators", path: "/dashboard/super-admin/administrators", tag: "@superadmin" },
  { role: "superadmin", name: "Plan catalog", path: "/dashboard/super-admin/plans", tag: "@superadmin" },
  { role: "superadmin", name: "Subscriptions", path: "/dashboard/super-admin/subscriptions", tag: "@superadmin" },
  { role: "superadmin", name: "Feature access", path: "/dashboard/super-admin/features", tag: "@superadmin" },
  { role: "superadmin", name: "Branding", path: "/dashboard/super-admin/branding", tag: "@superadmin" },
  { role: "superadmin", name: "Platform reports", path: "/dashboard/super-admin/reports", tag: "@superadmin" },
  { role: "superadmin", name: "Imports", path: "/dashboard/super-admin/imports", tag: "@superadmin" },
  { role: "superadmin", name: "Company support", path: "/dashboard/super-admin/support", tag: "@superadmin" },
  { role: "superadmin", name: "Deletion approvals", path: "/dashboard/super-admin/deletion-requests", tag: "@superadmin" },
  { role: "superadmin", name: "Audit history", path: "/dashboard/super-admin/audit", tag: "@superadmin" },
  { role: "superadmin", name: "Security sessions", path: "/dashboard/super-admin/security", tag: "@superadmin" },
];

export const customerPages: PageEntry[] = [
  { role: "customer", name: "Customer dashboard", path: "/customer", tag: "@customer" },
  { role: "customer", name: "Profile", path: "/customer/profile", tag: "@customer" },
  { role: "customer", name: "Society", path: "/customer/society", tag: "@customer" },
  { role: "customer", name: "Flat", path: "/customer/flat", tag: "@customer" },
  { role: "customer", name: "Cars", path: "/customer/car", tag: "@customer" },
  { role: "customer", name: "Book a wash", path: "/customer/book-service", tag: "@customer" },
  { role: "customer", name: "Bookings", path: "/customer/bookings", tag: "@customer" },
  { role: "customer", name: "Work status", path: "/customer/status", tag: "@customer" },
  { role: "customer", name: "Transactions", path: "/customer/transactions", tag: "@customer" },
  { role: "customer", name: "Wallet", path: "/customer/wallet", tag: "@customer" },
  { role: "customer", name: "Memberships", path: "/customer/memberships", tag: "@customer" },
  { role: "customer", name: "Support", path: "/customer/support", tag: "@customer" },
];

export const workerPages: PageEntry[] = [
  { role: "worker", name: "Worker dashboard", path: "/worker", tag: "@worker" },
  { role: "worker", name: "Assigned bookings", path: "/bookings", tag: "@worker" },
  { role: "worker", name: "Attendance", path: "/worker/attendance", tag: "@worker" },
  { role: "worker", name: "Attendance report", path: "/worker/attendance/report", tag: "@worker" },
  { role: "worker", name: "Leave and payroll", path: "/worker/leave-payroll", tag: "@worker" },
  { role: "worker", name: "Payslips", path: "/worker/leave-payroll/payslips", tag: "@worker" },
  { role: "worker", name: "Cash transactions", path: "/worker/cash-transactions", tag: "@worker" },
  { role: "worker", name: "Profile", path: "/profile", tag: "@worker" },
  { role: "worker", name: "Company", path: "/worker/company", tag: "@worker" },
];

export const allPages = [
  ...adminPages,
  ...superAdminPages,
  ...customerPages,
  ...workerPages,
];
