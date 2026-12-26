export type ValidationScenario = {
  name: string;
  invalidInput?: string;
  validInput?: string;
};

export type FormScenario = {
  role: "admin" | "superadmin" | "customer" | "worker";
  page: string;
  entity: string;
  fields: ValidationScenario[];
};

export const formScenarios: FormScenario[] = [
  {
    role: "admin",
    page: "/dashboard/society",
    entity: "Society",
    fields: [
      { name: "name", invalidInput: "", validInput: "E2E Society" },
      { name: "address", invalidInput: "", validInput: "E2E Address" },
      { name: "city", invalidInput: "", validInput: "Pune" },
      { name: "pincode", invalidInput: "123", validInput: "411001" },
      { name: "phone", invalidInput: "123", validInput: "9876543210" },
      { name: "email", invalidInput: "invalid", validInput: "e2e@example.test" },
      { name: "latitude", invalidInput: "91", validInput: "18.5204" },
      { name: "longitude", invalidInput: "181", validInput: "73.8567" },
    ],
  },
  {
    role: "admin",
    page: "/dashboard/flat",
    entity: "Flat",
    fields: [
      { name: "societyId", invalidInput: "", validInput: "existing society" },
      { name: "flatNumber", invalidInput: "", validInput: "A-101" },
      { name: "floorNumber", invalidInput: "-1", validInput: "1" },
      { name: "flatType", validInput: "2BHK" },
      { name: "area", invalidInput: "-1", validInput: "850" },
      { name: "status", validInput: "Available" },
    ],
  },
  {
    role: "admin",
    page: "/dashboard/car",
    entity: "Car",
    fields: [
      { name: "societyId", invalidInput: "", validInput: "existing society" },
      { name: "flatId", invalidInput: "", validInput: "existing flat" },
      { name: "ownerName", invalidInput: "", validInput: "E2E Owner" },
      { name: "ownerPhone", invalidInput: "123", validInput: "9876543210" },
      { name: "registrationNumber", invalidInput: "", validInput: "MH12E2E1234" },
      { name: "make", invalidInput: "", validInput: "Toyota" },
      { name: "model", invalidInput: "", validInput: "Innova" },
      { name: "color", invalidInput: "", validInput: "White" },
      { name: "carType", validInput: "SUV" },
      { name: "status", validInput: "Active" },
    ],
  },
  {
    role: "admin",
    page: "/dashboard/customers",
    entity: "Customer",
    fields: [
      { name: "name", invalidInput: "", validInput: "E2E Customer" },
      { name: "email", invalidInput: "invalid", validInput: "e2e.customer@example.test" },
      { name: "phone", invalidInput: "123", validInput: "9876543210" },
      { name: "password", invalidInput: "123", validInput: "TestPass123!" },
      { name: "address", validInput: "E2E address" },
      { name: "status", validInput: "ACTIVE" },
    ],
  },
  {
    role: "admin",
    page: "/dashboard/workers",
    entity: "Worker",
    fields: [
      { name: "name", invalidInput: "", validInput: "E2E Worker" },
      { name: "email", invalidInput: "invalid", validInput: "e2e.worker@example.test" },
      { name: "phone", invalidInput: "123", validInput: "9876543210" },
      { name: "societyIds", invalidInput: "", validInput: "existing society" },
      { name: "password", invalidInput: "123", validInput: "TestPass123!" },
      { name: "monthlySalary", invalidInput: "-1", validInput: "25000" },
      { name: "status", validInput: "ACTIVE" },
    ],
  },
  {
    role: "admin",
    page: "/dashboard/workers/shifts",
    entity: "WorkerShift",
    fields: [
      { name: "workerId", invalidInput: "", validInput: "existing worker" },
      { name: "societyId", invalidInput: "", validInput: "existing society" },
      { name: "shiftDate", invalidInput: "2000-01-01", validInput: "future date" },
      { name: "startTime", invalidInput: "25:00", validInput: "09:00" },
      { name: "endTime", invalidInput: "09:00", validInput: "17:00" },
    ],
  },
  {
    role: "admin",
    page: "/dashboard/wash-services",
    entity: "WashService",
    fields: [
      { name: "name", invalidInput: "", validInput: "E2E Wash" },
      { name: "price", invalidInput: "-1", validInput: "499" },
      { name: "durationMinutes", invalidInput: "0", validInput: "60" },
      { name: "status", validInput: "Active" },
      { name: "requiresWater", validInput: "true" },
    ],
  },
  {
    role: "admin",
    page: "/dashboard/plan",
    entity: "MembershipPlan",
    fields: [
      { name: "societyId", invalidInput: "", validInput: "existing society" },
      { name: "name", invalidInput: "", validInput: "E2E Monthly" },
      { name: "price", invalidInput: "-1", validInput: "2999" },
      { name: "includedWashes", invalidInput: "-1", validInput: "4" },
      { name: "validityDays", invalidInput: "0", validInput: "30" },
      { name: "status", validInput: "Active" },
    ],
  },
  {
    role: "admin",
    page: "/dashboard/offers",
    entity: "Offer",
    fields: [
      { name: "planId", invalidInput: "", validInput: "existing plan" },
      { name: "title", invalidInput: "", validInput: "E2E Offer" },
      { name: "discountType", validInput: "Percentage" },
      { name: "discountValue", invalidInput: "-1", validInput: "10" },
      { name: "couponCode", validInput: "E2E10" },
      { name: "usageLimit", invalidInput: "0", validInput: "10" },
      { name: "dates", invalidInput: "past", validInput: "future range" },
    ],
  },
  {
    role: "admin",
    page: "/dashboard/memberships",
    entity: "Membership",
    fields: [
      { name: "carId", invalidInput: "", validInput: "verified active car" },
      { name: "planId", invalidInput: "", validInput: "active plan" },
      { name: "startDate", invalidInput: "past", validInput: "today" },
      { name: "endDate", invalidInput: "before start", validInput: "after start" },
      { name: "paymentStatus", validInput: "Paid" },
    ],
  },
  {
    role: "admin",
    page: "/dashboard/bookingsNew",
    entity: "Booking",
    fields: [
      { name: "societyId", invalidInput: "", validInput: "existing society" },
      { name: "flatId", invalidInput: "", validInput: "existing flat" },
      { name: "carId", invalidInput: "", validInput: "verified active car" },
      { name: "serviceId", invalidInput: "", validInput: "active service" },
      { name: "bookingDate", invalidInput: "past", validInput: "future date" },
      { name: "bookingTime", invalidInput: "25:00", validInput: "10:00" },
      { name: "paymentType", validInput: "Individual" },
      { name: "remarks", validInput: "E2E booking" },
    ],
  },
  {
    role: "admin",
    page: "/dashboard/inventory",
    entity: "Inventory",
    fields: [
      { name: "sku", invalidInput: "", validInput: "E2E-SKU-001" },
      { name: "name", invalidInput: "", validInput: "E2E Shampoo" },
      { name: "unit", validInput: "bottle" },
      { name: "quantity", invalidInput: "-1", validInput: "100" },
      { name: "reorderLevel", invalidInput: "-1", validInput: "10" },
    ],
  },
  {
    role: "customer",
    page: "/customer/support",
    entity: "Complaint",
    fields: [
      { name: "category", invalidInput: "", validInput: "Other" },
      { name: "subject", invalidInput: "", validInput: "E2E Support" },
      { name: "message", invalidInput: "", validInput: "E2E support description" },
      { name: "bookingId", invalidInput: "random", validInput: "completed booking" },
    ],
  },
  {
    role: "worker",
    page: "/worker/attendance",
    entity: "Attendance",
    fields: [
      { name: "latitude", invalidInput: "91", validInput: "18.5204" },
      { name: "longitude", invalidInput: "181", validInput: "73.8567" },
      { name: "selfie", invalidInput: "unsupported", validInput: "supported image" },
    ],
  },
  {
    role: "worker",
    page: "/worker/leave-payroll",
    entity: "Leave",
    fields: [
      { name: "startDate", invalidInput: "past", validInput: "future date" },
      { name: "endDate", invalidInput: "before start", validInput: "after start" },
      { name: "leaveType", validInput: "Paid" },
      { name: "reason", invalidInput: "", validInput: "E2E leave" },
    ],
  },
  {
    role: "superadmin",
    page: "/dashboard/super-admin/administrators",
    entity: "AdminAccount",
    fields: [
      { name: "name", invalidInput: "", validInput: "E2E Admin" },
      { name: "email", invalidInput: "invalid", validInput: "e2e.admin@example.test" },
      { name: "phone", invalidInput: "123", validInput: "9876543210" },
      { name: "password", invalidInput: "123", validInput: "TestPass123!" },
      { name: "companyId", invalidInput: "", validInput: "existing company" },
      { name: "adminRoleId", invalidInput: "", validInput: "existing role" },
    ],
  },
  {
    role: "superadmin",
    page: "/dashboard/super-admin/plans",
    entity: "PlatformPlan",
    fields: [
      { name: "name", invalidInput: "", validInput: "E2E Plan" },
      { name: "price", invalidInput: "-1", validInput: "999" },
      { name: "billingInterval", validInput: "MONTHLY" },
      { name: "featureKeys", invalidInput: "unknown", validInput: "known feature keys" },
      { name: "limits", invalidInput: "-1", validInput: "100" },
    ],
  },
];
