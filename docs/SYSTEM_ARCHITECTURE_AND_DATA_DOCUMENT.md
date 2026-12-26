# Complete System Architecture, Feature, Workflow and Database Document

> Generated from the current repository implementation. It describes source-code behavior and is not a substitute for live MongoDB, provider, or end-to-end deployment verification.

Related documents:

- [Client user guide](./CLIENT_USER_GUIDE.md)
- [Ngrok local testing](./NGROK_LOCAL_TESTING.md)
- [Project status](../README.md)

## 1. System summary

The repository is a society-based car-wash SaaS platform with three applications:

| Application | Main role | Entry route |
|---|---|---|
| Web admin panel | Company/Super Admin operations | `/dashboard`, `/super-admin/login` |
| Worker mobile/web app | Attendance, shifts, assigned work, leave and payroll | `/worker` |
| Customer mobile/web app | Cars, bookings, memberships, wallet, payments and complaints | `/customer` |

Main technology:

- Client: React 18, TypeScript, Vite, Redux Toolkit Query, React Router
- Server: Node.js, TypeScript, Express
- Database: MongoDB + Mongoose
- Authentication: JWT, refresh/session-related server records, role checks
- Tenant isolation: `companyId` and optional society scope injected by tenancy middleware
- External integrations: Stripe, Aamarpay, uploads, email/OTP, QR and location/GPS features

The server API is mounted below `/api/v1` through [app/routes/index.ts](../Car-Wash-Booking-System-server/src/app/routes/index.ts).

## 2. Roles and access model

| Role | Account model | Access source | Main responsibilities |
|---|---|---|---|
| Super Admin | `User.role = superadmin` | Platform-level bypass | Companies, plans, subscriptions, features, branding, reporting, support and security |
| Company Admin | `User.role = admin` | `AdminRole.permissions` + company features | Company operations and role assignment |
| Customer | `Customer` model or customer login | Customer endpoints and ownership checks | Booking, vehicles, memberships, wallet and complaints |
| Worker | `Worker` linked to a `User`/worker login | Worker endpoints and assigned-record checks | Attendance, assigned tasks, cash, leave and payslips |

Company Admin permission modules are:

`dashboard`, `societies`, `flats`, `cars`, `customers`, `bookings`, `workers`, `attendancePayroll`, `services`, `memberships`, `payments`, `offers`, `reports`, `inventory`, `support`, `users`, `settings`.

Each module has `view` and `manage` flags. A GET request generally requires view/manage; mutations require manage. Super Admin support mode can temporarily grant page-level access.

## 3. Complete company feature entitlement list

Feature access is stored in `Company.features` and constrained by the assigned `PlatformPlan.features`. Company values cannot enable a module excluded by the plan.

| Feature key | UI label | Main effect |
|---|---|---|
| `bookings` | Bookings | Booking pages/APIs |
| `customers` | Customer management | Customer data and customer profile |
| `userManagement` | User management | `/dashboard/allUser` and user APIs |
| `societies` | Societies | Society/flat/car/location data |
| `workers` | Workers | Worker management and scheduling |
| `inventory` | Inventory | Inventory, stock and purchase records |
| `offers` | Offers | Offers and referral workflows |
| `reports` | Reports | General reports |
| `memberships` | Memberships | Plans and memberships |
| `payments` | Payments | Payment and cash reconciliation |
| `support` | Complaints & support | Customer complaints/support |
| `attendance` | Worker attendance | Attendance APIs |
| `locationBasedAttendance` | Location-based attendance | GPS/geofence attendance |
| `complaints` | Customer complaints | Complaint routes |
| `payroll` | Admin payroll | Payroll generation and approval |
| `leaveManagement` | Admin leave management | Leave request workflow |
| `employeeManagement` | Admin employee management | Worker management routes |
| `adminReports` | Admin reports | Admin report routes |
| `adminSettings` | Admin settings | Application settings |
| `automaticTaskAssignment` | Automatic task assignment | Automatic booking assignment |
| `taskRescheduling` | Admin task rescheduling | Admin booking rescheduling |
| `dataImportExport` | Data import/export | CSV and data import/export |
| `workerCarScan` / `customerCarQr` | Car QR workflow | Customer QR plus worker scan/verification |
| `adminSettings` | Admin settings | Includes settings, roles, and deletion-request workflow |

The car QR pair is synchronized: enabling `workerCarScan` enables `customerCarQr`, and both must be allowed by the plan.

## 4. Web routes

### Admin routes

| Route | Page/component | Required feature/permission concept |
|---|---|---|
| `/dashboard` | Dashboard | Dashboard |
| `/dashboard/company` | Company details | Company |
| `/dashboard/society` | Society management | `societies` |
| `/dashboard/flat` | Flat management | `societies` / society |
| `/dashboard/car` | Car management | `societies` / car |
| `/dashboard/customers` | Customer management | `customers` |
| `/dashboard/allUser` | All users | `userManagement` / users |
| `/dashboard/wash-services` | Wash services | `bookings` / services |
| `/dashboard/plan` | Membership plan setup | `memberships` |
| `/dashboard/memberships` | Customer memberships | `memberships` |
| `/dashboard/offers` | Offers/referrals | `offers` |
| `/dashboard/bookingsNew` | Booking management | `bookings` |
| `/dashboard/booking-assignment` | Worker assignment | `bookings` |
| `/dashboard/workers` | Worker management | `workers` / `employeeManagement` |
| `/dashboard/workers/shifts` | Schedule/list shifts | `workers` |
| `/dashboard/attendance` | Daily attendance | `attendance` / `attendancePayroll` |
| `/dashboard/leave-payroll` | Leave management | `leaveManagement` / `attendancePayroll` |
| `/dashboard/leave-payroll/payroll` | Payroll | `payroll` / `attendancePayroll` |
| `/dashboard/payments` | Payment reconciliation | `payments` |
| `/dashboard/cash-collections` | Cash collections | `payments` |
| `/dashboard/reports` | Reports | `reports` / `adminReports` |
| `/dashboard/inventory` | Inventory | `inventory` |
| `/dashboard/support` | Complaint/support management | `support` / `complaints` |
| `/dashboard/settings` | Settings and roles | `adminSettings` / settings |

Routes are declared in [Routes.tsx](../car_wash_client/src/routes/Routes.tsx).

### Customer routes

| Route | Page |
|---|---|
| `/customer/dashboard` | Customer dashboard |
| `/customer/profile` | Profile |
| `/customer/society` | Society |
| `/customer/flat` | Flat |
| `/customer/car` | Cars |
| `/customer/book-service` | Book wash |
| `/customer/bookings` | Booking history/status |
| `/customer/status` | Cleaning status |
| `/customer/memberships` | Membership purchase/status |
| `/customer/wallet` | Wallet |
| `/customer/transactions` | Transaction history |
| `/customer/support` | Complaints/support |

### Worker routes

| Route | Page |
|---|---|
| `/worker` | Worker dashboard |
| `/bookings` | Assigned bookings |
| `/worker/attendance` | Attendance punch/report |
| `/worker/attendance/report` | Attendance history |
| `/worker/leave-payroll` | Leave and payroll |
| `/worker/leave-payroll/payslips` | Payslips |
| `/worker/cash-transactions` | Cash collection transactions |
| `/profile` | Worker profile |

### Super Admin routes

`/dashboard/super-admin`, plus company list, administrators, plan catalog, subscriptions, feature access, branding, reports, imports, support, audit history and security.

### React Native mobile routes

The mobile app is in `cws/` and uses React Navigation. Feature-gated route registration is in [app-navigator.tsx](../cws/app/navigators/app-navigator.tsx).

| Mobile flow/route | Feature gate | Screen |
|---|---|---|
| `CustomerMain` / `CustomerDashboard` | `bookings` | Customer home |
| `CustomerBooking` | `bookings` | Customer booking |
| `CustomerTransactions` | `payments` | Payment history |
| `CustomerWallet` | `payments` | Wallet |
| `CustomerBookings` | `bookings` | Customer bookings |
| `CustomerStatus` | `bookings` | Booking/service status |
| `CustomerMemberships` | `memberships` | Memberships |
| `CustomerSupport` | `support` | Customer support |
| `CustomerSociety` | `societies` | Society asset page |
| `CustomerFlat` | `societies` | Flat asset page |
| `CustomerCar` | `societies` | Car asset page |
| `WorkerMain` / `WorkerDashboard` | `workers + bookings` | Worker overview |
| `WorkerJobs` | `workers + bookings` | Assigned schedule/jobs |
| `WorkerAttendance` | `workers` | Punch in/out |
| `WorkerAttendanceReport` | `workers` | Attendance report |
| `WorkerLeavePayroll` | `workers` | Leave/payroll |
| `WorkerCashTransactions` | `workers + payments` | Cash transactions |
| `WorkerProfile` / `CustomerProfile` | None | Profile |
| `WorkerCompany` / `CustomerCompany` | None | Company details |

## 5. Page and data-entry mapping

### Society

- Page: `/dashboard/society`
- Fields: name, address, city, state, pincode, contact person, phone, email, description, latitude, longitude
- System fields: `_id`, `status`, `verificationNote`, `createdBy`, `createdByRole`, `verifiedBy`, `verifiedAt`, timestamps
- Foreign relationships: tenant `companyId`; no required parent `Society` relationship
- Flow: create/edit/verify/reject → used by flats, cars, workers and plans

### Flat

- Page: `/dashboard/flat`
- Fields: society, flat number, block, floor, flat type, area, status, description
- Foreign relationships: `societyId → Society`
- System fields: verification status/note/actor, `isDeleted`, timestamps
- Flow: Society first, then flat, then customer/car assignment
- Unique constraint: active flat number unique within a society

### Customer

- Page: `/dashboard/customers` or `/customer/register`
- Fields: name, email, phone, password (create only), address, status, image
- Foreign/system: tenant `companyId`, referral code, role `CUSTOMER`, timestamps
- Flow: register/login → society/flat → cars → booking/membership

### Car

- Page: `/dashboard/car` or `/customer/car`
- Fields: society, flat, owner name/phone/email, registration number, make, model, color, image, car type, parking slot, status, description
- Foreign relationships: `societyId → Society`, `flatId → Flat`, `createdBy → User/Customer`
- System: verification status/note/actors, QR token, `isDeleted`
- Unique constraint: active registration number unique per company
- Flow: create → verification → active/verified state → membership/booking

### Worker

- Page: `/dashboard/workers`
- Fields: name, email, phone, societies, password, status, address, image, monthly salary, experienced flag
- Foreign relationships: `societyIds → Society[]`, login/worker user linkage, verification actor
- Flow: create/verify → society/shift assignment → auto/manual booking assignment

### Worker shift

- Page: `/dashboard/workers/shifts`
- Fields: worker, society, shift date, start time, end time
- Foreign relationships: `workerId → Worker`, `societyId → Society`, `createdBy/updatedBy → User`
- Tabs: `Schedule Shift` and `Scheduled Shifts`
- Flow: select worker/society/date/time → optional range create → list/edit/delete

### Wash service

- Page: `/dashboard/wash-services`
- Fields: name, description, category, price, duration, image, status and society-specific pricing/availability fields where applicable
- Foreign relationships: tenant/company and society where configured
- Flow: create/enable service → plan/membership snapshot or direct booking

### Membership plan

- Page: `/dashboard/plan`
- Fields: society, name, description, validity, wash count/frequency, price, selected services, status
- Foreign relationships: `societyId → Society`, optional wash-service references
- Flow: plan create → offer eligibility → customer purchase

### Membership

- Page: `/dashboard/memberships` or `/customer/memberships`
- Fields: customer, car, plan, offer, society, flat, start/end date, amount, payment status, included/used/reserved washes
- Foreign relationships: `carId`, `planId`, `offerId`, `societyId`, `flatId`, `workerId`, `assignedBy`
- Flow: validate active verified car → create pending membership → payment → active membership → schedule/reserve/use washes

### Booking

- Page: `/dashboard/bookingsNew` or `/customer/book-service`
- Fields: customer, society, flat, car, service, optional slot/membership, date/time, payment type, amount, remarks
- Foreign relationships: customer, society, flat, car, wash service, slot, membership and worker/user actors
- System fields: status, payment status/method/reference, cash settlement fields, assignment fields, QR/checklist/evidence fields
- Flow: validate → calculate amount/payment → assign worker/shift where applicable → execute → complete → reconcile

### Inventory

- Pages: `/dashboard/inventory`
- Collections: suppliers, items, stock, ledger and purchase orders
- Typical fields: item/SKU, category, unit, quantity, reorder level, society, supplier, purchase line, status, actor
- Flow: supplier/item setup → society stock → purchase order → stock ledger adjustment

### Attendance

- Page: `/dashboard/attendance` and `/worker/attendance`
- Fields: worker, society/shift, date, punch-in/out, source, GPS coordinates, device/location and status
- Optional feature: `locationBasedAttendance`
- Flow: validate shift/company location → punch in/out → calculate/approve report

### Leave

- Page: `/dashboard/leave-payroll` and `/worker/leave-payroll`
- Fields: worker, start/end date, leave type, half-day, reason, status, review note/reviewer
- Flow: worker applies → admin approves/rejects/cancels → payroll deduction

### Payroll

- Page: `/dashboard/leave-payroll/payroll`
- Fields: worker, period, salary/base pay, overtime, absence, paid leave, deductions, incentive, net/gross pay, status
- Flow: select period/workers → calculate draft → adjust → approve → pay

### Complaints

- Page: `/dashboard/support` and `/customer/support`
- Fields: customer, booking, category, subject, description, status, priority, messages/evidence, closure details
- Flow: customer raises → admin investigates → status updates/reply → resolution/closure

### Payments

- Pages: `/dashboard/payments`, `/dashboard/cash-collections`, customer wallet/transactions
- Fields: booking/membership/wallet target, amount, currency, provider, status, provider IDs, reference, refund data
- Flow: create pending transaction/checkout lock → provider callback/worker record → verify paid/failed/refunded

### Super Admin company operations

- Page: `/dashboard/super-admin/*`
- Fields: company identity/status, plan, subscription status/payment status/renewal/price/notes, limits, features, branding
- Flow: register company → assign plan → grant feature subset → manage subscription → audit/support/security

## 6. Primary end-to-end workflows

### 6.1 Company setup flow

1. Super Admin registers/activates company.
2. Super Admin selects or creates an active plan.
3. Super Admin assigns plan and company feature subset.
4. Company Admin creates/obtains societies and flats.
5. Admin creates wash services and membership plans/offers.
6. Admin creates and assigns workers and shifts.
7. Customers register and add society/flat/cars.
8. Societies/flats/cars are verified where required.
9. Bookings, memberships and operational reports become available.

### 6.2 Customer booking flow

1. Customer logs in.
2. Customer selects or creates a society/flat.
3. Customer registers a car.
4. Car is verified and set `Active`.
5. Customer selects a wash service.
6. System validates future date/time, service availability and company booking limits.
7. Customer chooses individual payment or membership.
8. If membership: included wash is reserved; if individual: payment transaction/checkout is created.
9. Worker is assigned automatically or manually.
10. Worker verifies QR, starts work and completes checklist/photos.
11. Booking becomes `Completed`; payment/cash status is reconciled.
12. Customer can rate/review and raise a complaint.

### 6.3 Membership flow

1. Customer selects active/verified car.
2. System finds plans valid for that car/society.
3. Customer selects plan and optional offer.
4. System calculates validity and total wash count.
5. Membership is created as `Pending`.
6. Stripe/offline/payment workflow changes it to `Paid`/`Active`.
7. Washes are reserved or scheduled.
8. Each completed booking consumes a reserved wash.
9. Expiry/cancellation changes membership availability.

### 6.4 Worker assignment and scheduling flow

1. Admin creates worker and assigns society IDs.
2. Admin creates a shift for worker/society/date/time.
3. Booking arrives for that society/date.
4. Automatic assignment logic checks active workers, assignments and availability.
5. Booking stores `workerId`, assignment source/time/actor.
6. Worker sees booking in `/bookings`.
7. Worker can update task/payment progress according to permissions and feature settings.

### 6.5 Worker wash-completion flow

1. Worker opens assigned booking.
2. Worker verifies the car QR if the car QR feature is enabled.
3. Worker starts work.
4. Before/after evidence/checklist is stored on the booking where implemented.
5. Worker completes the wash.
6. Booking status becomes `Completed`.
7. Cash or online payment is reconciled.

### 6.6 Attendance flow

1. Worker opens attendance page.
2. Server validates worker/shift/company rules.
3. Optional GPS/geofence check compares worker location to configured society/worksite.
4. Punch in/out creates attendance evidence and status.
5. Admin review/report reads aggregated attendance records.

### 6.7 Payroll flow

1. Admin verifies monthly salary and active worker records.
2. Admin selects date range.
3. Service calculates base pay, overtime, absence deductions and paid leave.
4. Payroll is saved as `Draft`.
5. Admin adds incentive/deduction adjustments.
6. Admin approves.
7. Admin records payment and reference.

### 6.8 Complaint flow

1. Customer creates complaint and optionally links a booking.
2. System stores customer/booking/description/evidence.
3. Admin reviews and changes status.
4. Messages and investigation details are appended.
5. Admin resolves/rejects/closes complaint.

### 6.9 Payment and refund flow

1. Create pending booking/membership/wallet payment transaction.
2. Apply provider checkout lock/idempotency key.
3. Provider callback or manual cash/UPI record updates status.
4. On success, set linked booking/membership to paid/active.
5. Refund requests create pending review status.
6. Approved refund creates refund history and provider/manual reference.

### 6.10 SaaS and support flow

1. Super Admin creates plan and feature/limit set.
2. Company is assigned plan and subscription state.
3. Company feature payload is restricted to plan features.
4. Admin role permissions control UI/API actions.
5. Admin may submit support ticket for a page.
6. Super Admin enters support mode for view or view/edit access.
7. Support write actions affect sandbox/session behavior as implemented.
8. Session ends and normal company access is restored.

Support lifecycle rules:

- `Exit` ends only the current Super Admin support session; it does not resolve or close the Admin's ticket.
- `Close` by the company Admin revokes support access and moves the ticket to `CLOSED`.
- `Resolve` by the Super Admin revokes support access and moves the ticket to `RESOLVED`.
- `Reopen` by the company Admin creates another active phase for the same unresolved/closed ticket.
- Starting or re-entering support rotates the temporary session token and reuses or recreates the isolated sandbox.
- Resolved, closed and reopened timestamps and actors are retained for audit/history.

### 6.11 Controlled data deletion flow

1. Company Admin opens `Request data deletion`.
2. Admin selects the record type/page, enters the exact record ID and label, and gives a reason.
3. Server verifies that the record belongs to the Admin's company and creates a `PENDING` request.
4. Super Admin opens `Data deletion approvals`.
5. Super Admin approves or rejects the request.
6. Approval updates the target record using a soft-delete field or status. It never calls a hard-delete operation.
7. Approval/rejection/request cancellation is recorded in the audit log.

## 7. MongoDB structure

MongoDB/Mongoose uses `_id: ObjectId` as the primary key for each collection. “Foreign key” is represented by `Schema.Types.ObjectId` with `ref` and is not an SQL foreign-key constraint. Enforcement comes from application logic and indexes.

Every tenant model normally receives `companyId`; society-scoped models also receive/derive `societyId`. Soft deletion usually uses `isDeleted`.

### Core identity and company collections

| Collection/model | Primary key | Important foreign references | Main fields |
|---|---|---|---|
| `User` | `_id` | `adminRoleId → AdminRole`, `societyIds[] → Society`, `companyId` | name, email, password, phone, role, status, sessionVersion |
| `Customer` | `_id` | `companyId → Company` | name, email, phone, password, address, status, referralCode |
| `Worker` | `_id` | `societyIds[] → Society`, `verifiedBy → User`, `companyId` | name, email, phone, status, salary, verification, lastActive |
| `AdminRole` | `_id` | no business parent | name, description, permissions, isActive |
| `Company` | `_id` | `planId → PlatformPlan`, `createdBy → User` | identity/contact/status, branding, limits, features, subscription |
| `PlatformPlan` | `_id` | none | name, price, billing, limits, features, isActive |

### Location and vehicle collections

| Collection/model | Primary key | Important foreign references | Main fields |
|---|---|---|---|
| `Society` | `_id` | `companyId`, `createdBy/verifiedBy` | name/address/location/status/verification |
| `Flat` | `_id` | `societyId → Society` | flat/block/floor/type/area/status/verification |
| `Car` | `_id` | `societyId`, `flatId`, `createdBy`, `verifiedBy` | owner/vehicle data/status/verification/QR |

Indexes include unique active flat number per society and unique active registration number per company.

### Booking, service and membership collections

| Collection/model | Primary key | Important foreign references | Main fields |
|---|---|---|---|
| `NewBooking` / `Booking` | `_id` | Customer, Society, Flat, Car, WashService, Slot, Membership, Worker, User | date/time/status/payment/assignment/QR/evidence/cash |
| `Booking` legacy | `_id` | `User`, `Service`, `Slot` | Legacy service/slot booking fields |
| `WashService` | `_id` | company/society context | name, price, duration, status, society/service configuration |
| `Plan` | `_id` | `Society`, `WashService[]` | plan and pricing terms |
| `Membership` | `_id` | `Car`, `Plan`, `Offer`, `Society`, `Flat`, `Worker`, `User` | dates, wash counts, schedule, payment/status |
| `RecurringBookingReminder` | `_id` | Customer, Society, NewBooking | monthly reminder/schedule state |
| `Slot` | `_id` | `Service`, `WashService` | date/time/capacity/availability |

### Worker operations collections

| Collection/model | Primary key | Important foreign references | Main fields |
|---|---|---|---|
| `WorkerShift` | `_id` | `workerId`, `societyId`, `createdBy/updatedBy` | date, start/end time |
| `Attendance` | `_id` | `workerId`, `societyId`, `workerShiftId` where linked | punch/status/location/selfie/time |
| `LeaveRequest` | `_id` | `workerId`, `reviewedBy` | period/type/reason/status |
| `Payroll` | `_id` | `workerId`, `generatedBy`, `approvedBy`, `paidBy` | period/base/gross/net/deduction/status |

### Payment and wallet collections

| Collection/model | Primary key | Important foreign references | Main fields |
|---|---|---|---|
| `PaymentTransaction` | `_id` | `NewBooking`, `Membership`, `Customer`, `recordedBy`, `recordedByWorker` | purpose/provider/status/reference/refund |
| `PaymentDetails` / `Payment` | `_id` | booking/customer context | provider-specific payment details |
| `Wallet` | `_id` | `Customer` | balance/loyalty/transaction state |
| `AamarpayAttempt` | `_id` | booking/membership context | provider attempt/session/status |

### Complaints, offers and inventory

| Collection/model | Primary key | Important foreign references | Main fields |
|---|---|---|---|
| `Complaint` | `_id` | `Customer`, `NewBooking`, `closedBy` | category/status/messages/evidence |
| `Offer` | `_id` | `Plan`, society context | discount/validity/eligibility |
| `Referral` | `_id` | referrer/referred Customer, Membership | referral reward state |
| `CouponCustomerUsage` | `_id` | Offer, Customer | eligibility/usage |
| `CouponRedemption` | `_id` | Offer, Customer, Membership | redeemed state |
| `InventoryItem` | `_id` | tenant/company | SKU/name/category/unit/reorder |
| `InventorySupplier` | `_id` | tenant/company | supplier details/status |
| `InventoryStock` | `_id` | Item, Society | quantity/location |
| `InventoryLedger` | `_id` | Item, Society, actor | quantity movement/reason |
| `InventoryPurchaseOrder` | `_id` | Society, Supplier, actor, item lines | order/status/line quantities |

### Settings, support and audit collections

| Collection/model | Primary key | Important foreign references | Main fields |
|---|---|---|---|
| `AppSettingsRecord` | `_id` | optional society | global/society configuration |
| `ActivityLog` | `_id` | `userId`, `companyId` | page/action/device metadata |
| `AuditLog` | `_id` | actor, company | security/admin audit event |
| `CompanySupportRequest` | `_id` | Company, User | page/access/status/description |
| `CompanySupportSession` | `_id` | actor, Company, support request | support access state |
| `SuperAdminSession` | `_id` | Super Admin User | device/session revocation |
| `LoginChallenge`, `LoginOtp`, `PasswordReset` | `_id` | User/account context | OTP/challenge expiry/state |
| `SuperAdminBootstrap` | `_id` | bootstrap User | setup state |

## 8. API module map

The API modules are mounted by [app/routes/index.ts](../Car-Wash-Booking-System-server/src/app/routes/index.ts):

| API prefix | Module |
|---|---|
| `/api/v1/auth` | Login, password, OTP/session auth |
| `/api/v1/user` | Admin/user management |
| `/api/v1/societies` | Societies |
| `/api/v1/flats` | Flats |
| `/api/v1/cars` | Cars/QR |
| `/api/v1/customers` | Customers |
| `/api/v1/services`, `/slots`, `/wash-services` | Services/slots/wash services |
| `/api/v1/plans`, `/memberships`, `/offers` | Plans/memberships/offers |
| `/api/v1/bookings` | Booking CRUD/status/assignment/reminders |
| `/api/v1/workers` | Worker, shifts, attendance, leave, payroll |
| `/api/v1/payment` | Stripe/Cash/UPI/Aamarpay/wallet/refund |
| `/api/v1/reports` | Reports |
| `/api/v1/inventory` | Inventory |
| `/api/v1/complaints` | Complaints |
| `/api/v1/settings` | App settings/roles/admin access |
| `/api/v1/activity` | Activity/page view logging |
| `/api/v1/companies` | Companies/plans/subscriptions/features/support |
| `/api/v1/uploads` | Image uploads |
| `/api/v1/cron/booking-reminders` | Scheduled reminder execution |

Route names and handlers are the authoritative source in each `*.route.ts` file.

## 9. Authorization and tenant enforcement

Server middleware:

1. Validates authentication and role.
2. Loads company for non-Super-Admin users.
3. Checks company status/subscription context.
4. Maps request path to company feature keys.
5. Rejects disabled company features.
6. Maps request path to Admin permission module.
7. Checks GET view/manage or mutation manage permission.
8. Sets tenant context for company and optional society.

Key implementation: [auth.ts](../Car-Wash-Booking-System-server/src/app/middlewares/auth.ts).

Tenant behavior:

- Company-scoped records receive `companyId`.
- Society-scoped records receive society context or society IDs.
- Worker identity can span assigned societies.
- Super Admin requests are generally platform-only.
- Support mode has separate access/session controls.

## 10. Status conventions

Main booking statuses:

- `Pending`
- `Confirmed`
- `InProgress`
- `Completed`
- `Cancelled`

Payment statuses:

- `Pending`
- `Paid`
- `Failed`
- `Refunded`

Worker status:

- `ACTIVE`
- `INACTIVE`

Society/flat/car verification:

- `PENDING`
- `VERIFIED`
- `REJECTED`

Membership status:

- `Pending`
- `Active`
- `Expired`
- `Cancelled`

Payroll status:

- `Draft`
- `Approved`
- `Paid`

## 11. Known implementation and verification gaps

The repository status file identifies areas requiring live or extended verification:

- Production Aamarpay credentials and live checkout
- Live tenant isolation on dedicated MongoDB deployment
- Full QR, photo/checklist and before/after workflow validation
- Live SMS/email/OTP delivery
- Live Stripe webhook and refund reconciliation
- Live GPS/geofence behavior on real devices
- Production SaaS billing automation
- Full support-sandbox parity
- Audit attribution for every platform action
- Scheduler/cron reliability in production hosting

## 12. Recommended handover data pack

For operational use, prepare a separate deployment sheet containing:

- Company name/domain/branding
- Enabled feature keys
- Active plan and limits
- Admin role-to-permission matrix
- Initial societies/flats
- Wash services/pricing/duration
- Membership plans/offers
- Worker names/society assignments/shifts
- Payment providers/environments
- Notification and upload configuration
- Backup/restore owner
- Support escalation and on-call owner

Do not store passwords, OTPs, Stripe secrets, JWT secrets or MongoDB credentials in this document or source control.
