# Car Wash Booking System – Module Implementation Status

mobile app - worker or customer ke drawer menu hai wo step wise set krne hai... current menu hai wo random show ho rhe hai,
or worker module me "Society manaagement" ka menu nhi aayega...

-- Drawer ka ui bhi mordern ui me hi chahhiye.. current ui hai wo simple ui hai...

punch in tab ka ui - mordern ui chahiye...
us me 3 button hai 
 952813
> **Client user guide:** [Open the client guide](./docs/CLIENT_USER_GUIDE.md) for application access, user roles, setup order, and customer/admin/worker CRUD workflows.
> **Remote testing:** [Ngrok setup](./docs/NGROK_LOCAL_TESTING.md) explains how to share the local web, API, and mobile app across networks.
> **Complete system architecture:** [Open the system/data document](./docs/SYSTEM_ARCHITECTURE_AND_DATA_DOCUMENT.md) for feature inventory, workflows, page fields, API modules and MongoDB relationships.
> **Web automation suite:** [Open the automation module](./automation/README.md) for role/page route matrices, field inventory, smoke tests and Playwright execution.

## Project Overview

The Car Wash Booking System is a society-based car wash management platform consisting of three major applications:

1. **Admin Panel** – Centralized management of societies, customers, cars, workers, memberships, bookings, payments and reports.
2. **Worker App** – Task management, attendance, booking execution and service tracking.
3. **Customer App** – Car management, wash booking, membership, payments and service history.

---

# 1. Admin Panel

| Module | Status | Implementation Details |
|---|---|---|
| Dashboard | ✅ Implemented | Booking, society, flat, car, customer, worker, membership and service statistics |
| Society Management | ✅ Implemented | Society creation and management |
| Flat Management | ✅ Implemented | Society-wise flat management |
| Customer Management | ✅ Implemented | Customer create, view, update and delete |
| Car Management | ✅ Implemented | Customer car registration and management |
| Membership & Plans | ✅ Implemented | Membership plans, charges and customer memberships |
| Wash Services | ✅ Implemented | Wash service creation and management |
| Booking Management | ✅ Implemented | Booking creation, listing, status updates, cancellation and reviews |
| Booking Assignment | ✅ Implemented | Worker assignment and unassignment |
| Worker Management | ✅ Implemented | Worker creation, profile, login and booking management |
| Attendance Management | ✅ Implemented | Worker punch-in, punch-out and daily attendance reports |
| Payment Management | ⚠️ Partial / verify | Stripe, cash and UPI flows are present; Aamarpay checkout currently targets its sandbox |
| Booking schedule selection | ✅ Implemented | Customers choose their own booking date/time; an active worker assigned to that Society is auto-assigned |
| Coupon & Referral | ✅ Implemented | Coupon redemption, referrals and wallet referral rewards |
| Payroll Management | ✅ Implemented | Salary calculation, leave/attendance deductions and payslips |
| Reports & Analytics | ✅ Implemented | Dashboard statistics, analytics and exports |
| Inventory Management | ✅ Implemented | Stock, consumables and purchase management |
| Complaint & Support | ✅ Implemented | Customer complaint and ticket management |
| Settings & Permissions | ✅ Implemented | Role-based permissions and application configuration |
| Company / SaaS Management | ⚠️ Partial / verify | Company plans, subscriptions, quotas and branding are present; subscription billing is manual |
| Society-wise Data Isolation | ⚠️ Partial / verify | Tenant scoping and cross-society/company regression tests are present; live MongoDB verification remains |

# 2. Super Admin

| Module | Status | Implementation Details |
|---|---|---|
| Initial setup & sign-in | ✅ Implemented | One-time bootstrap uses a private setup secret; Super Admin login is separate |
| Platform overview | ✅ Implemented | Platform-wide company, booking, customer, worker and revenue metrics |
| Company management | ✅ Implemented | Register companies, activate/deactivate workspaces and create company administrators |
| Plans & entitlements | ✅ Implemented | Manage plans, limits, features, subscription state and manual renewal dates |
| Company branding | ⚠️ Partial / verify | Branding settings exist; custom domains require DNS and host-routing configuration |
| Reports & data import | ✅ Implemented | Company reports/CSV export and validated customer, vehicle, service and worker imports |
| Company support | ⚠️ Partial / verify | Admin ticket-gated, page-scoped VIEW/EDIT support with isolated Super Admin data; full UI gating and live MongoDB verification remain |
| Security & active sessions | ⚠️ Partial / verify | Per-device session list/revocation and logout are implemented; 2FA is deferred and the current login flow is unchanged |
| Audit history | ⚠️ Partial / verify | Audit views exist; some Super Admin actions are recorded with the generic `admin` actor role |
| SaaS billing | ⬜ Planned | Plan status and payment references are managed manually; automatic SaaS charges are not implemented |
| Additional Super Admin accounts | ⚠️ Partial / verify | Initial bootstrap is present; a separate workflow to manage additional Super Admins was not confirmed |

### Company-level feature entitlements

Super Admins centrally manage company subscriptions, plans, company feature grants, administrator roles, and support access. From **Super Admin → Company feature access**, each company receives only enabled capabilities; a plan is the maximum grant, and the company's feature settings can further restrict it. Disabled features are enforced by the API and hidden in relevant web/mobile flows. New companies and plans start with core operations enabled; optional/premium modules must be granted by the Super Admin. Previously saved company grants are preserved.

- Company customer and user management, bookings, locations, workers, services, memberships, payments, inventory, offers, complaints, reports, and settings
- Worker attendance, including optional GPS/geofence-based attendance; payroll and leave management
- Automatic task assignment, admin task rescheduling, and data import/export
- The car QR workflow: when enabled, customers can generate a car QR and workers must scan it before starting work; when disabled, neither customer QR generation nor worker scan verification is available

# 3. Worker App

| Module | Status | Implementation Details |
|---|---|---|
| Dashboard | ✅ Implemented | Worker overview and assigned booking summary |
| My Tasks | ✅ Implemented | Assigned bookings, filters, search and status updates |
| My Schedule | ✅ Implemented | Booking schedule and worker shift scheduling |
| QR Scanner | ✅ Implemented | QR scanning and car verification |
| Wash Checklist | ⚠️ Partial / verify | Cleaning progress and before/after photo workflow is present; full workflow needs validation |
| Attendance | ✅ Implemented | Punch-in/out, selfie support, GPS geofence and attendance history |
| My Earnings | ✅ Implemented | Cash transaction information, payroll and earnings summary |
| Leave Management | ✅ Implemented | Leave application, approval and leave balance |
| Worker Profile | ✅ Implemented | Worker profile and attendance information |

# 4. Customer App

| Module | Status | Implementation Details |
|---|---|---|
| Home Dashboard | ✅ Implemented | Customer dashboard, activity summary and upcoming bookings |
| My Cars | ✅ Implemented | Customer vehicle management |
| Society & Flat | ✅ Implemented | Customer society and flat selection/setup |
| Book a Wash | ✅ Implemented | Service selection, date, slot and payment |
| My Bookings | ✅ Implemented | Booking history, status and cancellation |
| Membership | ✅ Implemented | Membership purchase and details |
| My Wallet | ✅ Implemented | Stripe recharge, eligible booking payments, transaction history and loyalty-point conversion |
| Payments & Transactions | ✅ Implemented | Payment processing and transaction history |
| Service History | ⚠️ Partial / verify | Booking-linked wash history is available; full real-user regression and any separate service-history report remain to verify |
| Offers & Rewards | ✅ Implemented | Coupon redemption, referral rewards and wallet loyalty points |
| Complaints & Support | ✅ Implemented | Complaint creation and support ticket tracking |
| Profile & Settings | ✅ Implemented | Customer profile and application settings |
| Booking Reviews | ✅ Implemented | Customer feedback and booking reviews |

---

# 5. Status Legend

| Status | Meaning |
|---|---|
| ✅ Implemented | Implementation is present in the repository; deployment and end-to-end behavior are not implied |
| ⚠️ Partial / verify | Some functionality exists, but scope or end-to-end coverage needs confirmation |
| ⬜ Planned | No complete implementation has been confirmed |

### Implemented / available

- Coupon and referral management
- Payroll and earnings
- Advanced reports and analytics
- Worker shift scheduling and GPS attendance verification
- Automatic worker assignment
- Booking reminders
- Customer wallet, recharge and wallet-based booking payments
- Customer loyalty points and referral rewards
- Customer offers and rewards
- Profile and application settings
- Inventory management
- Complaint and support management
- QR code scanner and verification
- Worker leave management
- Role-based permissions
- Super Admin active-session listing and revocation

### Partial / needs verification

- Company Support sandbox UI coverage and live MongoDB integration verification
- Society-wise tenant isolation against a dedicated live MongoDB test deployment
- Dedicated customer service-history reports beyond booking-linked history
- Production Aamarpay configuration; current checkout code uses the sandbox endpoint
- Full real-user end-to-end worker checklist and before/after photo verification
- Full company SaaS readiness (company plans, subscriptions, quotas and branding are present)
- Super Admin audit actor-role attribution for platform actions
- Society-level analytics beyond the currently available report filters
- Live scheduler, SMTP, Stripe and real-device GPS validation

### Planned / not confirmed

- Automatically creating recurring bookings (monthly reminders to rebook are available)
- Live worker location tracking beyond attendance geofence validation
- Smart booking recommendations
- Automated membership renewal
- WhatsApp notifications
- Firebase Cloud Messaging push notifications
- Super Admin 2FA (deferred; current login flow unchanged)

---

# 6. Project Architecture

| Application | Technology |
|---|---|
| Backend API | Node.js, Express.js, TypeScript |
| Database | MongoDB |
| Admin Panel | React.js, TypeScript |
| Mobile Application | React Native |
| API Integration | RTK Query |
| Authentication | JWT-based authentication |
| Payment Integration | Stripe, Cash/UPI; Aamarpay checkout currently uses sandbox |
| Notifications | SMTP email; Firebase Cloud Messaging not confirmed |

---

**Project Goal:** Build a complete, scalable and multi-society Car Wash Management SaaS platform with centralized administration, efficient worker operations and a seamless customer booking experience.

# 7. Current Roadmap and Progress

**Last reviewed: 2026-12-03**

| Workstream | Status | Completed | Remaining |
|---|---|---|---|
| Super Admin pages | ✅ Implemented | Overview, companies, administrators, plans/subscriptions, reports/imports, audit history, routes and sidebar navigation | Audit actor-role cleanup and full deployment regression |
| Company Support sandbox | ⚠️ Partial / verify | Admin-created tickets, page-scoped VIEW/EDIT access, server-side restrictions and isolated support data | Ensure every VIEW-only page hides/disables CRUD; live MongoDB tests for denied access, sandbox writes, revoke/expiry cleanup and unchanged company data |
| Shifts, GPS and auto-assignment | ⚠️ Core implemented / verify | Shift scheduling and batch auto-assignment; unit tests cover shift timing, overlap, approved leave and assignment eligibility | Attendance table/layout review, full end-to-end suite, web/mobile location permission and real-device checks |
| Booking reminders | ⚠️ Implemented / deployment verification pending | Five-minute Vercel Cron is defined in `Car-Wash-Booking-System-server/vercel.json`; retry and monthly reminder logic have tests | Configure production `CRON_SECRET`/SMTP and verify delivery/retry against staging and an SMTP sandbox |
| Wallet, payments and payroll | ⚠️ Core implemented / production verification pending | Wallet ledger/idempotency, Stripe webhook/refund logic and payroll calculations have regression tests; scoped reports exclude global wallet top-ups | Verify live/staging Stripe flows, MongoDB replica-set transactions, wallet history/refunds and payslips |
| Society isolation and release checks | ⚠️ Regression tested / live verification pending | Backend regression tests cover Admin company boundaries, Worker society assignments, scoped reads/aggregations and rejected writes | Run against a dedicated MongoDB test deployment; separate existing build/type-check failures from feature regressions |
| Super Admin security | ⚠️ Partial by scope | Active-session list, single/other-session revocation, server-side logout and optional email OTP sign-in | 2FA is deferred; password sign-in remains available |

## Additional Requested Features

| Feature | Status | Remaining work |
|---|---|---|
| Customer notifications | ⬜ Pending / partial foundations | Unified booking, reminder, payment and complaint notifications across email, push and SMS; configure and verify delivery providers |
| Operations dashboard | ⬜ Pending | Today's bookings, missed shifts, unresolved complaints and low-stock alerts |
| Service quality | ⚠️ Partial | Booking reviews and complaints exist; post-wash photo review and complaint follow-up workflow need completion/verification |
| Inventory automation | ⚠️ Partial | Inventory management exists; low-stock alerts, reorder suggestions and supplier purchase tracking remain |
| 2FA | ⏸️ Deferred | Not implemented because the current login flow was requested to remain unchanged |

## Verification Snapshot

- Backend test suite: **49 tests passing** in the latest run.
- Targeted lint for changed session-management files passes. Existing unrelated lint/type errors remain elsewhere.
- Backend and frontend production builds are not currently clean due to pre-existing errors in payment/service code and unused frontend imports/variables.
- No live MongoDB support-sandbox, Stripe, production email or real-device GPS run has been performed.

## Estimated Completion

**Overall project: approximately 65% complete.** This is a manual estimate, not a code-line metric: core feature implementation is roughly **80%**, while production/integration verification is around **55–60%**. The estimate includes the newer requested features and the remaining live deployment checks; it is not a claim that every implemented module is production-verified.

**Suggested next order:** finish Company Support UI and MongoDB sandbox verification; complete Shifts/Phase 3 end-to-end checks; verify reminders, Stripe, payroll and society isolation in staging; then implement notifications, operations dashboard, service-quality extensions and inventory automation.

## External Services and Environment Configuration

Configure these variables in the backend environment (`Car-Wash-Booking-System-server/.env` locally, or the deployment provider's environment settings). Use `Car-Wash-Booking-System-server/.env.example` as the template. Do not commit `.env` files or real secret values.

| Module / service | Required configuration | Purpose |
|---|---|---|
| Core server and database | `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | MongoDB connection and signed access/refresh tokens |
| Stripe payments | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `APP_BASE_URL` | Booking and wallet checkout, webhook verification, and payment return URLs |
| AamarPay | `AMRPAYID`, `AMRPAYKey`, `AMRPAYVERIFYURL`, `API_PUBLIC_URL` | Payment initiation and callback/transaction verification |
| Email OTP authentication | `BREVO_API_KEY`, `BREVO_SENDER_NAME`, `BREVO_SENDER_EMAIL`, optional `BREVO_REPLY_TO` | Backend-only transactional login/reset OTPs and password-change confirmations; sender must be verified in Brevo |
| Booking reminders and notifications | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Existing SMTP-based booking reminders and notifications |
| Scheduled booking reminders | `CRON_SECRET` | Protects the five-minute booking-reminder endpoint configured in `Car-Wash-Booking-System-server/vercel.json` |
| Image uploads | Local server filesystem | Saves files in `Car-Wash-Booking-System-server/uploads/images` and serves them from the API |
| Super Admin bootstrap | `SUPER_ADMIN_SETUP_SECRET` | Protects initial Super Admin setup |
| Web/API connectivity | `APP_BASE_URL`, `API_PUBLIC_URL`, `CORS_ALLOWED_ORIGINS` | Payment redirects, public callbacks, and allowed browser origins |
| General server settings | `PORT`, `NODE_ENV`, `BCRYPT_SALT_ROUNDS`, `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN` | Server port, runtime mode, password hashing cost, and token lifetimes |

Email OTP login and password recovery use the backend's Brevo integration; no Brevo credentials belong in web or mobile configuration. Set a verified sender email and never commit API keys. Existing reminder delivery still uses SMTP and `CRON_SECRET`. Image uploads use the backend's local `uploads/images` directory and need no third-party image-provider key. The server must run on a host with persistent disk storage; Vercel serverless storage is ephemeral and cannot retain these uploads. The current AamarPay initiation code uses its sandbox URL; `AMRPAYURL` is listed in the backend config but is not currently used by that code path. The frontend `.env.example` contains no provider secrets.

### Email OTP login and password recovery

The backend centralizes email delivery through Brevo; web and React Native clients
use the same versioned API and do not call Brevo directly. OTPs expire in five
minutes, are single-use, and have five verification attempts. Resend has a
60-second cooldown and up to five requests per email per 15 minutes. Password
recovery verifies the OTP first, then uses a short-lived single-use reset token;
the OTP itself cannot create a normal login session.

Set `BREVO_API_KEY`, `BREVO_SENDER_NAME=Deverp`, `BREVO_SENDER_EMAIL`, and
optionally `BREVO_REPLY_TO` in the backend's local `.env` or deployment
environment. Verify the sender address in the Brevo account first. See
`Car-Wash-Booking-System-server/README.md` for the request/response shapes and
testing details. For local testing, mock Brevo's `POST /v3/smtp/email` endpoint
and use non-production OTP accounts. Deploy the backend configuration before
enabling email OTP options in the web and mobile applications.


// On booking - 
Created 1; 7 booking(s) failed; 0 checkout(s) could not be opened. Dec 4, 2026: Booking date and time cannot be in the past · Dec 6, 2026: The company has reached its monthly booking plan limit (1). · Dec 7, 2026: The company has reached its monthly booking plan limit (1). · Dec 8, 2026: The company has reached its monthly booking plan limit (1). · Dec 9, 2026: The company has reached its monthly booking plan limit (1). · Dec 10, 2026: The company has reached its monthly booking plan limit (1). · Dec 11, 2026: The company has reached its monthly booking plan limit (1).

// Cleaning Status


// customer side "Purchase a membership" 
plan list to empty aa rhi hai...

// Purchase a membership
{
    "success": false,
    "message": "Validation Error",
    "errorSources": [
        {
            "path": "body",
            "message": "Unrecognized key: \"couponCode\""
        }
    ]
}


Notification -
location - attendance time
single day full service --- flow

https sms

24 hr/
recharege hona jaruri hai

https://docs.httpsms.com/features/scheduling-sms-messages

UPI - 
OTP - 

https://mayankdeveloper.site/projects/upi-gateway
npm install react-native-gesture-handler@2.33.0 --save-exact
nvm install 22.13.0
nvm use 22.13.0

node -v
cd android

./gradlew --stop

rm -rf .gradle
rm -rf build
rm -rf app/build
rm -rf app/.cxx

rm -rf ../node_modules/react-native-gesture-handler/android/.cxx
rm -rf ../node_modules/react-native-gesture-handler/android/build

cd ..