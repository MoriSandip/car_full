# Car Wash Booking System
//sandip
A simple and efficient car wash booking system.

## Table of Contents

- [Description](#description)
- [Features](#features)
- [Installation](#installation)
- [Environment Variables](#environment-variables) -[Technology Stack](#technology-stack)

## Description

This project is a Car Wash Booking System that allows users to book car wash services conveniently. It utilizes a MongoDB database for storing user and booking information, and JSON Web Tokens (JWT) for authentication.

### Technology Stack

- **TypeScript**: The primary programming language for its type safety and modern features.
- **Express.js**: The web framework for building the API.
- **Mongoose**: The Object Data Modeling (ODM) library for MongoDB, used for data validation and schema modeling.

## Features

- User registration and authentication
- Booking car wash services
- JWT-based authentication
- Password hashing using bcrypt

## Installation

1. Clone the repository

   ```bash
   git clone https://github.com/ekramul28/Car-Wash-Booking-System-server.git
   cd car-wash-booking-system
   ```

2. Install dependencies

   ```bash
   npm install
   ```

   or if you use yarn

   ```bash
   yarn install
   ```

## Environment Variables

Copy `Car-Wash-Booking-System-server/.env.example` to `.env` in the server
directory, then replace the placeholder values for your local or deployed
environment. Payment provider and email settings are optional until those
integrations are enabled.

Use distinct cryptographically random JWT secrets and keep all credentials in
the server environment or a secrets manager; never commit them or expose them
through client build variables. The server refuses to start with missing,
weak, or identical JWT secrets. Set `CORS_ALLOWED_ORIGINS` to the exact
comma-separated web origins used by your deployment.

The separate Super Admin pages are `/super-admin/login` and
`/super-admin/register`; the corresponding API endpoints are
`POST /api/v1/auth/super-admin/login`,
`GET /api/v1/auth/super-admin/bootstrap-status`, and
`POST /api/v1/auth/super-admin/register`. Super Admin accounts use the
distinct `superadmin` user role; existing ordinary `admin` accounts do not
close bootstrap registration. Set a unique
`SUPER_ADMIN_SETUP_SECRET` of 32 to 256 characters in the server environment
before opening the registration page. The API never returns the configured
secret; the operator supplies it only in the registration request.
Registration closes after the first Super Admin is created; the one-time claim
and account creation use a MongoDB transaction, so the database must support
transactions (for example, MongoDB Atlas or a replica set). Standard Admin
password and OTP sign-in endpoints accept company Admins only.

Super Admin sign-ins are tracked as individual sessions. Review active sessions
with `GET /api/v1/auth/super-admin/sessions`, revoke one with
`DELETE /api/v1/auth/super-admin/sessions/:sessionId`, revoke other devices with
`DELETE /api/v1/auth/super-admin/sessions/others`, and end the current session
with `POST /api/v1/auth/super-admin/logout`. Revoked sessions cannot use their
access token or refresh token. Tokens issued before session tracking was enabled
must sign in once again. The existing login flow and mutation confirmation
dialog remain unchanged; 2FA has not been enabled.

Email/password sign-in remains available. Admin, Super Admin, customer, and
worker accounts can also sign in with a six-digit email OTP sent by the backend
through Brevo.
OTP codes are HMAC-hashed, expire after five minutes, allow five attempts, and
are single-use. Email OTP requests validate the account against the selected
role and return an error when no eligible account matches. Resending is limited
to one request per minute, with up to five requests per email in 15 minutes;
OTP requests are also rate-limited by IP.
The browser and mobile app never send email or generate OTPs directly.

Password recovery uses a separate six-digit OTP followed by a short-lived,
single-use reset token. Verifying a recovery code never creates a login
session. Password changes invalidate existing sessions and send a confirmation
email. Configure a verified Brevo sender with `BREVO_API_KEY`,
`BREVO_SENDER_NAME`, and `BREVO_SENDER_EMAIL` in the backend environment. SMTP
remains separately configurable for booking reminders and other existing
notifications.

Image uploads are stored on the API server in
`Car-Wash-Booking-System-server/uploads/images` and served from
`/uploads/images/<filename>`. `POST /api/v1/uploads/images` accepts a
`multipart/form-data` file field named `image` (JPEG, PNG, or WebP, up to 15 MB)
and returns both an absolute `data.url` and the relative `data.path`. The
existing base64 JSON request shape remains supported for older app versions.
No ImgBB key is required. The server must have a persistent writable
filesystem. Vercel serverless functions do not provide persistent local
storage, so this upload mode requires running the API on a server or volume
that retains files across requests and restarts.
Development image URLs use the API request host so mobile devices can load
uploads through the LAN address. Production deployments should set
`API_PUBLIC_URL` to the externally reachable API origin.

### Firebase push notifications

The API sends mobile and web push notifications through Firebase Cloud Messaging HTTP
v1. Configure `FCM_PROJECT_ID`, `FCM_CLIENT_EMAIL`, and `FCM_PRIVATE_KEY` from
a service account with the Firebase Cloud Messaging API permission. The private
key belongs only in the API environment/secrets manager. If these settings are
missing, notification records are still saved, but push delivery is marked
failed or pending and is not sent.

Authenticated clients register and remove device tokens at
`POST/DELETE /api/v1/notifications/devices`. The notification center API is
`GET /api/v1/notifications?page=1&limit=20`, `PATCH
/api/v1/notifications/:id/read`, and `PATCH /api/v1/notifications/read-all`.
Device tokens are scoped to the signed-in user and role; refresh replaces the
old token for that installation. Invalid FCM tokens are deactivated. One
notification record is stored per recipient and event, with push attempts and
delivery status.

Configure a Firebase Android app for `com.cwapp`, then add its
`google-services.json` to `cws/android/app`. Add the matching
`GoogleService-Info.plist` to the `CwApp` iOS target and configure APNs
authentication in Firebase Console. The Android app creates its default
notification channel at startup and requests Android 13+ notification
permission. iOS notification permission is requested by the app. No Firebase
configuration file or credential is committed to this repository.

For browser push, set the public Firebase Web App values and Web Push VAPID key
as `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`,
`VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`,
`VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, and
`VITE_FIREBASE_VAPID_KEY` in the web build environment. Enable Firebase Cloud
Messaging and configure the site's allowed web push domain. These client values
are public configuration; never put a Firebase service-account key in the web
client. Browser push requires HTTPS (localhost is permitted for development)
and users must grant notification permission.

Web and mobile sign-in also offer an OTP flow for admin, customer, and worker
accounts. Request a code with `POST /api/v1/auth/otp/request` using `role`,
`channel` (`email` or `phone`), and the registered `identifier`, then verify
with `POST /api/v1/auth/otp/verify` using those fields and the six-digit `code`.
Until an SMS/email provider is configured, non-production environments use
the fixed development code `123456`; no message is actually delivered. Login
codes expire after five minutes and are single-use, with up to five attempts.
OTP login intentionally returns HTTP 503 when `NODE_ENV=production` until a
real delivery provider is connected.
The web client requires `VITE_API_BASE_URL` to point to the HTTPS API in
production. Set `apiOrigin` in `CwApp/app.json` to that same HTTPS API origin
before building the mobile app; an empty origin is intentionally not deployable.

Individual bookings can be paid online in INR with Stripe Checkout. Configure a
Stripe webhook for `POST /api/v1/payment/stripe/webhook` and subscribe to
`checkout.session.completed`, `checkout.session.async_payment_succeeded`, and
`checkout.session.expired`, `checkout.session.async_payment_failed`, and
`charge.refunded`. The webhook must be publicly reachable; payment is
verified server-side before the booking is marked paid. Admins can also record
Cash or UPI payments for unpaid individual bookings.

The customer web app must be reachable at `APP_BASE_URL`; Stripe returns
customers to `/customer/bookings` after checkout. Keep Stripe keys only in the
server environment and use Stripe test keys and a test webhook secret during
development.

## Super Admin and company onboarding

The web admin panel has a Super Admin page at `/dashboard/super-admin`.
Super Admins can register companies, create company administrator accounts,
and assign each administrator an active permission role. Create or edit those
roles in `/dashboard/settings` before assigning them to company administrators.
Company registration and administrator management are also available through
the Super Admin-only `GET/POST /api/v1/companies` and
`PATCH /api/v1/companies/:id/status` endpoints.

On server startup, existing operational records are assigned to a protected
`Default Company`; existing Super Admin accounts remain platform-wide. New
company administrators, workers, customers, bookings, settings, and related
operational records are scoped to their company. Web customer registration
requires selecting an active company. Older clients that do not send a
`companyId` continue to register under the default company.

Super Admin accounts are limited to platform/company administration and cannot
use society-operational routes. Company administrators receive a company and
an active permission role from the Super Admin; their allowed operations are
scoped to that company and do not require individual society assignments.
Company admins use their role permissions to manage company operations and
assign workers to societies. Assign every worker to at least one society in
Worker Management; worker operational queries remain restricted to their
assigned societies.

The Super Admin page also shows platform-wide company, booking, customer,
active-worker, and paid-revenue totals, plus company-by-company comparisons and
an onboarding checklist. Payment readiness reflects the platform-level Stripe
or AamarPay environment configuration; payment credentials are not exposed in
the dashboard.

Super Admins can enable or disable company administrator accounts and request a
password-reset email through `PATCH /api/v1/settings/admin-users/:id/status`
and `POST /api/v1/settings/admin-users/:id/password-reset`. SMTP must be
configured for reset emails. Disabling an account blocks requests immediately
and revokes its existing sessions. `GET /api/v1/settings/audit-logs` provides
paginated company, role, administrator, and admin sign-in history; passwords
and reset codes are never stored in audit records.

### SaaS controls

Subscription billing is manual: there is no SaaS charge or payment capture.
Super Admins create and maintain plans at `GET/POST /api/v1/companies/plans`
and `PATCH /api/v1/companies/plans/:id`, then assign a plan and update its
status, payment status, renewal date, and manual price through
`PATCH /api/v1/companies/:id/subscription`. Plan limits and included features are snapshotted when
assigned. Monthly booking limits use the UTC calendar month; worker limits
count active workers and society limits count non-deleted societies. Creating
bookings, workers, and societies is rejected when a configured limit is met.
Past-due, suspended, cancelled, or expired subscriptions cannot make write
requests.
Unassigned companies retain unlimited access for backward compatibility.

Company feature flags are enforced by the API and can be changed through
`PATCH /api/v1/companies/:id/features`. Company-filtered date reports are
available from `GET /api/v1/companies/reports`; the CSV version is
`GET /api/v1/companies/reports/export`. Export actions, plan/subscription
changes, feature changes, branding changes, imports, and support sessions are
recorded in the audit history.

Company branding (logo URL, app name, support contact, and optional custom
domain) is managed through `PATCH /api/v1/companies/:id/branding` and exposed
to the public registration page by `GET /api/v1/companies/branding?companyId=<id>`.
Custom-domain values are configuration only: DNS and deployment host routing
must also be configured before a custom domain can serve the company.

Imports accept CSV-derived JSON rows through
`POST /api/v1/companies/:id/imports/:type` for `customers`, `vehicles`,
`services`, or `workers`, with a maximum of 500 rows per request. Each row is
validated and imported independently; the response reports created rows and
row-numbered failures. Vehicle rows require existing company-owned
`societyId` and `flatId` values. Customer passwords may be omitted (a random
unshared password is generated); worker rows must include an initial password.
Treat import CSVs containing passwords as sensitive and remove them after use.

Super Admins can start a 15-minute read-only company support session. The
returned opaque token is sent in the `x-support-session` header alongside the
normal Super Admin access token. The server scopes reads to that company,
rejects all mutations and platform-administration endpoints, and audits each
authenticated read. The session can be ended from the dashboard or expires
automatically.

## Car QR verification

Customer-added cars remain unavailable for booking until an admin verifies
them. Verification issues a unique QR token; the customer can display that
car's QR code from the car details in the web or mobile app. The assigned
worker scans it from the task before starting work. The server validates car
ownership, verification state, booking date, booking assignment, and QR match,
then permits the start action only for the worker and car that were verified.
Editing a customer's car returns it to pending verification and invalidates
its previous QR token.

## Membership purchase and payment

Customers can view active plans and offers for their society, buy a membership
for their own verified active car, and pay online. Membership dates and price
are calculated by the server from the selected plan, optional eligible offer,
and requested start date. A membership becomes active only after successful
payment; zero-price memberships activate immediately. Customer endpoints are
`GET /api/v1/memberships/mine` and
`POST /api/v1/memberships/purchase`.
If a monthly plan has no configured Daily WashService, purchase selects an
active service matching the plan's listed services, or the first active service
alphabetically if there is no match, and saves it on the plan. If no active wash
service is configured, purchase still succeeds; monthly wash scheduling can be
completed after the service is configured. Generating the monthly schedule or
assigning workers does not undo a successful membership purchase.
Stripe membership checkout starts at
`POST /api/v1/payment/stripe/membership-checkout`; payment verification uses
the same authenticated `/api/v1/payment/stripe/confirm` endpoint as bookings.

Admins can review transaction history at
`GET /api/v1/payment/transactions`, record Cash/UPI membership payments at
`POST /api/v1/payment/memberships/:membershipId/offline`, and refund an eligible
payment at `POST /api/v1/payment/transactions/:transactionId/refund`. Stripe
refunds are submitted to Stripe; offline refunds require a refund reference.
Completed/in-progress bookings and memberships with used or reserved washes
cannot be refunded. Refunds also update the related booking/membership and are
included in the payment transaction audit trail.

## Customer wallet, rewards, and payment reporting

Customers can view wallet balances and activity at `GET /api/v1/payment/wallet`.
Wallet top-ups use Stripe Checkout through
`POST /api/v1/payment/wallet/recharge-checkout`; the permitted range is INR 100
to INR 50,000, in whole paise. Configure the Stripe webhook described above;
the authenticated return confirmation and webhook both apply top-ups
idempotently. Wallet booking payment is available at
`POST /api/v1/payment/wallet/pay-booking` and requires enough balance to cover
the entire payable amount. Partial wallet/Stripe payments are not supported.
Wallet top-ups cannot be refunded from the Admin screen. A full Stripe refund
or chargeback reverses the top-up; if the funds were already spent, the wallet
may become negative and future credits repay the deficit. Partial Stripe
top-up refunds are not automatically reconciled.

Customers earn one loyalty point per INR 100 actually paid for bookings or
memberships (wallet top-ups do not earn points). One point can be converted to
INR 1 wallet credit at `POST /api/v1/payment/wallet/redeem-points`. Balance
changes are recorded in the wallet transaction ledger.

The referred customer continues to receive a discount of up to INR 100 on
their first membership. The referrer receives INR 100 wallet credit after that
membership's first successful payment; free memberships do not trigger a
payment reward. Wallet top-ups are reported separately from collected service
revenue to avoid counting the same funds again when spent on a booking.

## Membership wash booking and worker assignment

Monthly membership washes are automatically scheduled across the plan validity
dates after the membership is active. Other membership bookings use dates
selected by the customer. Customer booking and monthly schedule creation do not
require an available worker or a pre-created slot; unassigned bookings remain
available for later admin assignment. Admins can assign a worker once from a
membership booking in the booking assignment screen using `PATCH
/api/v1/bookings/memberships/:membershipId/assign-worker`. This assigns all
upcoming, not-yet-started washes already booked for that membership and saves
the worker on the membership, so future washes booked against it are assigned
automatically. To remove the membership-wide assignment and unassign its
upcoming washes, use `PATCH
/api/v1/bookings/memberships/:membershipId/unassign-worker`. Completed and
in-progress washes are not changed. Workers see each booked wash as a separate
dated task.

## Rescheduling and notifications

Customers and admins can reschedule a booking with `PATCH
/api/v1/bookings/:id`, supplying `bookingDate`, `bookingTime`, and an available
time. A legacy `slotId` remains optional; customer booking times are generated
from the society's configured operating hours, so a worker or pre-created slot
is not required. The server validates hours and date restrictions, then
automatically assigns a suitable worker when possible. Bookings without a
matching worker remain unassigned for later admin assignment. Started,
completed, cancelled, and membership-out-of-period bookings cannot be
rescheduled. Configure SMTP to email customers about payment, booking status,
assignment, and reschedule events; active workers also receive assignment
emails. Notification delivery errors are logged without undoing a completed
booking or payment operation.
The server's `vercel.json` schedules `GET /api/v1/cron/booking-reminders` every
five minutes. Vercel sends `Authorization: Bearer <CRON_SECRET>` automatically
when `CRON_SECRET` is configured for the deployment. Set `CRON_SECRET` to a
unique random value of at least 32 characters, plus `SMTP_HOST`, `SMTP_PORT`,
`SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM`, in the Vercel Production
environment, then redeploy. Do not commit these values or use the `.env.example`
placeholders in production. The endpoint rejects requests when the secret is
missing or invalid.

Booked-wash emails are sent within five minutes of 24 hours before the
appointment. If email delivery fails, the reminder claim is released so a later
five-minute invocation can retry; Vercel itself does not retry failed cron
invocations. Customers can also set monthly rebooking prompts from booking
history; these prompt customers to book again and do not reserve a slot or
charge them. Test email delivery and retries only against a staging database
and an SMTP sandbox/mail sink before enabling production reminders.
Do not use default or example admin credentials. Provision administrator
accounts through a trusted, access-controlled deployment process and use a
unique password.

## Worker leave, reassignment, and payroll

Set each worker's positive `monthlySalary` from the admin worker form before
generating payroll. Workers can submit future single- or multi-day paid/unpaid
leave requests, including half-day requests for a single date. Admin approval
requires every active booking assigned to that worker during the leave range to
be reassigned to an active replacement worker. Rejected requests do not affect
payroll; approved paid/unpaid leave is included in the payroll calculation.

Admins generate payroll for a custom date range (1–62 days) after the period has
closed. The system prorates monthly salary by each calendar month's actual day
count, deducts unpaid leave and weekday absences, and adds overtime at 1.5× the
salary-derived hourly rate for recorded attendance beyond 8 hours per day.
Overlapping payroll periods are rejected. Generated payslips start as Draft,
must be approved, then can be manually marked Paid with an optional payment
reference. Workers can view their payslips in the web/mobile app; the web
version can be printed or saved as PDF. Before approval, administrators can
add a manual incentive and/or extra deduction with optional notes; adjustments
recalculate gross and net pay and remain locked after approval.

Worker endpoints:

- `POST /api/v1/workers/leaves` and `GET /api/v1/workers/leaves/mine`
- `DELETE /api/v1/workers/leaves/:id` (pending requests only)
- `GET /api/v1/workers/payroll/mine`

Admin endpoints:

- `GET /api/v1/workers/leaves` (includes affected bookings)
- `PATCH /api/v1/workers/leaves/:id/review` with `decision`, optional `leaveType`
  and, when approving, `reassignments: [{ bookingId, workerId }]`
- `POST /api/v1/workers/payroll/generate` with `periodStart` and `periodEnd`
- `GET /api/v1/workers/payroll`
- `PATCH /api/v1/workers/payroll/:id` with `action: "approve"` or
  `action: "pay"` and optional `paymentReference`


Email OTP endpoints accept an optional account `role`. The backend infers the
role when the email matches exactly one eligible account:

- `POST /api/v1/auth/email/send-otp` and
  `POST /api/v1/auth/email/resend-otp`: `{ "email": "user@example.com", "role": "customer" }`
- `POST /api/v1/auth/email/verify-otp`:
  `{ "email": "user@example.com", "role": "customer", "otp": "123456" }`
- `POST /api/v1/auth/password/forgot-otp` and
  `POST /api/v1/auth/password/resend-otp`: `{ "email": "user@example.com", "role": "CUSTOMER" }`
- `POST /api/v1/auth/password/verify-otp`:
  `{ "email": "user@example.com", "role": "CUSTOMER", "otp": "123456" }`
- `POST /api/v1/auth/password/reset`:
  `{ "resetToken": "...", "newPassword": "...", "confirmPassword": "..." }`

Password recovery always returns the same request message whether or not an
eligible account exists. Passwords must be 8-72 characters and contain an
uppercase letter, lowercase letter, and number. MongoDB creates the OTP,
throttle and reset-token expiry indexes from their Mongoose schemas.

All login endpoints (`/api/v1/auth/login`,
`/api/v1/auth/super-admin/login`, `/api/v1/auth/super-admin/register`,
`/api/v1/customers/login`,
`/api/v1/workers/login`, `/api/v1/auth/otp/request`, and
`/api/v1/auth/otp/verify`) allow up to 15 requests per client device or IP
address in a 15-minute window. Email OTP routes additionally allow up to 20
requests per IP and five OTP requests per email in 15 minutes, with a 60-second
resend cooldown. Further requests receive HTTP 429.
The default limiter store is in-memory and is per server process; use a shared
rate-limit store for deployments running multiple server instances.

## Worker schedule

Admins assign existing bookings to workers from the web booking-assignment
screen. Workers can retrieve their paginated assignments with
`GET /api/v1/workers/assigned-bookings`; optional `from=YYYY-MM-DD` and
`toExclusive=YYYY-MM-DD` query parameters filter the schedule to a date range
whose start is included and end is excluded. The mobile app uses these filters
to display a month at a time and groups the returned jobs by date.
The worker web Monthly Schedule and mobile Jobs tab display a month calendar
with assigned-job counts by day, month navigation, a Today shortcut, and a
time-sorted agenda for the selected date. Search and status filters update both
the calendar counts and the selected-day agenda.
Workers can start a confirmed booking only at or after its scheduled date and
time in India Standard Time. The API rejects early starts with HTTP 400 and
leaves the booking unchanged.

New individual bookings are automatically assigned to an eligible worker.
Date-range booking screens submit multiple dates through one
`POST /api/v1/bookings/batch` request. Its `bookings` array uses the same
fields as `POST /api/v1/bookings`; the response separates created bookings from
per-date failures. The company booking quota is applied to admin-created
bookings, while customer bookings are not blocked by that quota.
Admins can also run automatic assignment for unassigned individual bookings in
a date range of up to 31 days with
`POST /api/v1/bookings/auto-assign` and a request body such as:

```json
{ "from": "2026-12-01", "to": "2026-12-31" }
```

Assignment chooses the worker with the fewest open bookings who is active,
assigned to the booking's society, scheduled for the full booking duration, not
on approved leave, and free from overlapping work. The response reports
scanned, assigned, and still-unassigned counts. Membership bookings that have
no assigned worker are not batch auto-assigned.

Admins schedule one shift per worker/date in the Worker Shifts screen. A
verified society must have both latitude and longitude configured in its admin
form, and each scheduled worker must be assigned to that society. Admin APIs
are `GET /api/v1/workers/shifts?month=YYYY-MM` for a full month or
`GET /api/v1/workers/shifts?date=YYYY-MM-DD` for one date,
`POST /api/v1/workers/shifts`, and `POST /api/v1/workers/shifts/range` for an
inclusive date range in one request. The range endpoint returns `created` and
per-date `failures` arrays. Single-shift updates and deletions remain
`PATCH /api/v1/workers/shifts/:id` and `DELETE /api/v1/workers/shifts/:id`;
workers can view their date-specific shift
with `GET /api/v1/workers/shifts/mine`. Shift times use Asia/Kolkata time and
must end on the same day.

## Slot schedule

Admins can create wash-service slots for an inclusive date range with
`POST /api/v1/slots/wash-services`, using `startDate`, `endDate`, `startTime`,
and `endTime`. The service's configured duration determines the slots generated
for every day in that range. If slots already exist for any requested day, the
request is rejected without creating slots for the other days. The legacy
single-day `date` field remains supported.

## Worker attendance

Workers can punch in once per India-local calendar day and punch out once after
punching in. A shift must be scheduled for the date, and both actions require a
JPEG, PNG, or WebP selfie (up to 5 MB) plus the device's current GPS coordinates
within the configured geofence of the shift's society. Configure
`ATTENDANCE_GEOFENCE_RADIUS_METERS` as `400` or `500` (default `500`). The shift
API provides the assigned society coordinates and active radius for client-side
verification; the server independently verifies coordinates before recording
attendance and stores the calculated distance, not the submitted coordinates.
Worker-only endpoints are `GET /api/v1/workers/attendance/me`,
`GET /api/v1/workers/attendance/my-history?page=1&limit=10`,
`POST /api/v1/workers/attendance/punch-in`, and
`POST /api/v1/workers/attendance/punch-out`; punch requests send a JSON body:

```json
{
  "selfie": "data:image/jpeg;base64,...",
  "latitude": 19.076,
  "longitude": 72.8777
}
```
The history endpoint returns only the authenticated worker's records, newest
first, with pagination metadata.

Admins can retrieve a worker-wise daily report with
`GET /api/v1/workers/attendance?date=YYYY-MM-DD` and optionally filter by
`workerId`. Active workers with a scheduled shift and no record are reported as
absent; workers without a shift are reported as not scheduled.

## Reports and analytics

Admin reports are filterable by an inclusive `from`/`to` date range and optional
`societyId`; a report range can cover up to 366 calendar days.
`GET /api/v1/reports/analytics` returns booking status and daily trends,
collected/refunded transaction totals, revenue by day and transaction type,
payment provider totals, and society, service, and worker performance.
Collected revenue is based on payment transactions recorded during the selected
range; it includes both booking and membership transactions. Booking performance
uses the scheduled booking date, while revenue uses the transaction date.
Wallet top-ups are customer-level funds and are included only in unscoped
platform reports; society/company-scoped reports exclude them. Wallet payments
are attributed to the society of the booking where the funds are spent.

`GET /api/v1/reports/bookings` returns paginated booking details for the same
filters (`page`, default 1; `limit`, default 50 and maximum 500). Both report
endpoints require administrator authentication. The web reports screen exports
the analytics summaries and all matching booking rows as CSV; booking exports
are capped at 20,000 rows per download.

## Inventory and purchasing

Inventory items and suppliers are shared catalog records, while stock balances
and stock-movement history are maintained per verified society. Items have a
unique SKU, unit, default cost, and low-stock threshold. Manual receipts,
consumption issues, and corrections are audited in an append-only ledger;
negative stock is rejected. Stock valuation uses weighted-average unit cost.

Purchase orders progress from Draft to Ordered, can be received in multiple
partial deliveries, and become Received when all ordered quantities arrive.
Every received quantity updates the society balance and creates a ledger entry.
Draft or not-yet-received orders can be cancelled. Stock adjustments and
purchase receipts are transactional, so MongoDB must run as a replica set or
sharded cluster (MongoDB Atlas supports this).

Admin endpoints under `/api/v1/inventory`:

- `GET/POST /items`, `PATCH /items/:id`
- `GET/POST /suppliers`, `PATCH /suppliers/:id`
- `GET /stock?societyId=...`, `POST /stock/adjust`
- `GET /ledger?societyId=...&page=1&limit=50`
- `GET/POST /orders?societyId=...`
- `PATCH /orders/:id/place`, `POST /orders/:id/receive`,
  `PATCH /orders/:id/cancel`

The admin inventory page includes society-level low-stock alerts, stock value,
supplier and purchase-order management, partial receiving, ledger history, and
CSV exports. Consumption is recorded manually; automatic per-wash deductions
require configured material recipes and are not enabled.

## Settings and administrator permissions

The admin Settings & Permissions page supports custom administrator roles with
per-module `view` and `manage` permissions. `manage` includes read access;
server middleware enforces permissions for API requests as well as the web
navigation. Existing administrator accounts without an assigned custom role
remain Super Admins. Only Super Admins can create, edit, or delete roles and
assign roles to administrator accounts. The API prevents removing or demoting
the last active Super Admin.

Application settings have global defaults and optional per-society overrides.
Society settings inherit each field from global defaults unless that field is
explicitly different; saving a value back to its global value removes that
override. The configuration includes the application name, support email and
phone, same-day booking availability, maximum advance booking days, and
cancellation/rescheduling cutoffs. A cutoff of zero disables the cutoff.
Each location can configure up to two non-overlapping same-day operating
windows per weekday; customer slots follow these windows. New configurations
default to 10:00–17:00 with an optional second window. Worker shifts are used
for automatic assignment, but a customer booking remains confirmed/pending and
unassigned if no worker is available; an admin can assign a worker later.
Worker shifts remain one per worker per date and do not cross midnight. Booking
policy settings are enforced server-side. The public endpoint
`GET /api/v1/settings/public?societyId=...` returns the effective, non-secret
settings for customer applications.

Super Admin endpoints are under `/api/v1/settings/roles` and
`/api/v1/settings/admin-users`. Admins with settings view/manage access can use
`GET /api/v1/settings/config?societyId=...`; changing or resetting settings
requires manage permission. `GET /api/v1/settings/me/access` returns the
authenticated administrator's effective permissions.

## Platform activity logs

Authenticated API activity for Admins, Customers, and Workers is recorded with
the account, company, HTTP action, normalized endpoint, response status, client
platform (`web`, `mobile`, or `unknown`), timestamp, request duration, IP
address, and user agent. Login attempts are also recorded when an account
identifier is available. Web route visits and mobile screen visits are recorded
separately, including visits where page data is served from cache. Request
bodies, passwords, and authentication tokens are not stored. Activity records
are platform-wide and can only be queried by a Super Admin through
`GET /api/v1/settings/activity-logs`; the web page is available from Super
Admin navigation as **Activity Logs**. The endpoint supports pagination and
filtering by account role, source platform, HTTP method/page visit, status code,
date range, company, and account/endpoint search.

## Complaints and support tickets

Customers can create tickets from the web or mobile app, view only their own
tickets, and continue the message thread until it is closed. An optional
booking reference is accepted only when the booking belongs to the authenticated
customer. A customer reply reopens a Resolved ticket; Closed tickets cannot
receive customer replies.

Customer endpoints:

- `POST /api/v1/complaints` with `category`, `subject`, `message`, and optional
  `bookingId`
- `GET /api/v1/complaints/mine?page=1&limit=20`
- `GET /api/v1/complaints/mine/:id`
- `POST /api/v1/complaints/mine/:id/replies` with `message`

Admins can search and filter the inbox, respond to customers, and update ticket
status (`Open`, `InProgress`, `Resolved`, or `Closed`) and priority (`Low`,
`Normal`, or `High`) from the web dashboard. Admin endpoints are
`GET /api/v1/complaints`, `GET /api/v1/complaints/:id`,
`POST /api/v1/complaints/:id/replies`, and `PATCH /api/v1/complaints/:id`.
