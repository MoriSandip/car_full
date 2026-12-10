# Car Wash SaaS --- Complete System Flowcharts

> Complete visual representation of the supplied architecture document.
> Diagrams reflect the repository behavior described in the source; they
> do not replace live MongoDB, payment-provider, device, or production
> verification.

## 1. Overall system architecture

``` mermaid
flowchart TB
    subgraph Users["Users / Access Channels"]
        SA["Super Admin"]
        CA["Company Admin"]
        CU["Customer"]
        WK["Worker"]
    end

    subgraph Apps["Applications"]
        WEB["Web Admin Panel"]
        CUST["Customer Web / Mobile App"]
        WORK["Worker Web / Mobile App"]
        RN["React Native App"]
    end

    subgraph Server["Backend — Node.js + Express + TypeScript"]
        API["REST API /api/v1"]
        AUTH["Authentication / JWT / Session"]
        TENANT["Tenant + Society Context"]
        FEATURE["Plan Feature Entitlement"]
        PERM["Role Permission Checks"]
        MOD["Business Modules"]
    end

    subgraph Data["MongoDB + Mongoose"]
        ID["Users / Customers / Workers"]
        TEN["Companies / Plans / Roles"]
        LOC["Societies / Flats / Cars"]
        OPS["Bookings / Services / Memberships"]
        HR["Shifts / Attendance / Leave / Payroll"]
        FIN["Payments / Wallet / Refunds"]
        EXTRA["Inventory / Complaints / Offers / Logs"]
    end

    subgraph External["External Services"]
        STRIPE["Stripe"]
        AAMAR["Aamarpay"]
        UPLOAD["Image / File Uploads"]
        MSG["Email / OTP"]
        GPS["GPS / Geofence"]
        QR["QR Verification"]
    end

    SA --> WEB
    CA --> WEB
    CU --> CUST
    WK --> WORK
    CU --> RN
    WK --> RN
    WEB --> API
    CUST --> API
    WORK --> API
    RN --> API
    API --> AUTH --> TENANT --> FEATURE --> PERM --> MOD
    MOD --> Data
    MOD <--> STRIPE
    MOD <--> AAMAR
    MOD <--> UPLOAD
    MOD <--> MSG
    MOD <--> GPS
    MOD <--> QR
```

## 2. Role and access model

``` mermaid
flowchart TD
    LOGIN["User opens application"] --> AUTH["Authenticate credentials / JWT"]
    AUTH --> VALID{"Authentication valid?"}
    VALID -- No --> DENY["Reject / Login again"]
    VALID -- Yes --> ROLE{"Identify role"}
    ROLE -- Super Admin --> SUPER["Platform-level access"]
    ROLE -- Company Admin --> COMPANY["Load company + AdminRole"]
    ROLE -- Customer --> CUSTOMER["Customer endpoints + ownership checks"]
    ROLE -- Worker --> WORKER["Worker endpoints + assigned-record checks"]

    COMPANY --> FEATURE["Check company plan features"]
    FEATURE --> FOK{"Feature enabled?"}
    FOK -- No --> DENY
    FOK -- Yes --> PERM["Check module permission"]
    PERM --> ACTION{"Requested action"}
    ACTION -- GET --> VIEW["Require view or manage"]
    ACTION -- Create / Update / Delete --> MANAGE["Require manage"]
    VIEW --> TENANT["Apply companyId / optional society scope"]
    MANAGE --> TENANT
    SUPER --> PLATFORM["Platform administration routes"]
    CUSTOMER --> OWNER["Validate customer ownership"]
    WORKER --> ASSIGNED["Validate worker assignment / scope"]
    TENANT --> EXEC["Execute authorized API"]
    PLATFORM --> EXEC
    OWNER --> EXEC
    ASSIGNED --> EXEC
```

### Company Admin permission modules

``` mermaid
flowchart LR
    ADMIN["Company Admin"] --> MODULES["AdminRole.permissions"]
    MODULES --> D["dashboard"]
    MODULES --> S["societies / flats / cars"]
    MODULES --> C["customers / users"]
    MODULES --> B["bookings / services"]
    MODULES --> W["workers"]
    MODULES --> H["attendancePayroll"]
    MODULES --> M["memberships / offers"]
    MODULES --> P["payments"]
    MODULES --> R["reports / inventory"]
    MODULES --> SUP["support / settings"]
    D --> FLAGS["Each module: view + manage"]
    S --> FLAGS
    C --> FLAGS
    B --> FLAGS
    W --> FLAGS
    H --> FLAGS
    M --> FLAGS
    P --> FLAGS
    R --> FLAGS
    SUP --> FLAGS
```

## 3. SaaS company onboarding and feature entitlement

``` mermaid
flowchart TD
    START["Super Admin registers / activates company"] --> PLAN["Select or create active PlatformPlan"]
    PLAN --> ASSIGN["Assign plan to Company"]
    ASSIGN --> FEATURES["Set company feature subset + limits"]
    FEATURES --> CONSTRAINT["Company features constrained by plan features"]
    CONSTRAINT --> ADMIN["Company Admin account / permissions"]
    ADMIN --> SOC["Create or obtain Societies"]
    SOC --> FLAT["Create Flats"]
    FLAT --> SERVICE["Configure Wash Services"]
    SERVICE --> MEMBERSHIP["Configure Membership Plans / Offers"]
    MEMBERSHIP --> WORKER["Create Workers + Society Assignments"]
    WORKER --> SHIFT["Create Worker Shifts"]
    SHIFT --> CUSTOMER["Customer registration + Society / Flat / Car"]
    CUSTOMER --> VERIFY["Verify Society / Flat / Car where required"]
    VERIFY --> READY["Bookings and memberships available"]
```

### Feature entitlement decision

``` mermaid
flowchart TD
    REQUEST["User requests feature / API"] --> PLAN["Read PlatformPlan.features"]
    PLAN --> COMPANY["Read Company.features"]
    COMPANY --> ALLOWED{"Feature allowed by BOTH plan and company?"}
    ALLOWED -- No --> BLOCK["Reject feature access"]
    ALLOWED -- Yes --> PERM["Continue role / permission checks"]
    PERM --> OK["Allow request"]
    QR["workerCarScan"] --> SYNC["Synchronize customerCarQr"]
    SYNC --> PLANQR["Both QR keys must be allowed by plan"]
```

## 4. Customer onboarding and vehicle setup

``` mermaid
flowchart TD
    REG["Customer registers / logs in"] --> SOC["Select or create Society"]
    SOC --> FLAT["Select / create Flat"]
    FLAT --> CAR["Register Car"]
    CAR --> DATA["Enter registration number, make, model, color, parking slot"]
    DATA --> VERIFY["Admin verification"]
    VERIFY --> STATUS{"Car verified and Active?"}
    STATUS -- No --> WAIT["Wait / correct details / verification"]
    STATUS -- Yes --> READY["Car can be used for booking or membership"]
    READY --> BOOK["Book wash service"]
    READY --> MEMBER["Purchase membership"]
```

## 5. Customer booking --- end-to-end

``` mermaid
flowchart TD
    A["Customer logs in"] --> B["Select Society / Flat"]
    B --> C["Select active verified Car"]
    C --> D["Choose Wash Service"]
    D --> E["Choose date / time / optional slot"]
    E --> VALIDATE["Validate future date, service availability and company booking limits"]
    VALID{"Booking valid?"}
    VALIDATE --> VALID
    VALID -- No --> ERROR["Show validation error / choose again"]
    ERROR --> D
    VALID -- Yes --> PAYTYPE{"Payment choice"}
    PAYTYPE -- Individual payment --> TXN["Create pending payment transaction / checkout"]
    PAYTYPE -- Membership --> RESERVE["Validate membership and reserve included wash"]
    TXN --> PROVIDER["Stripe / Aamarpay / Cash / UPI workflow"]
    PROVIDER --> PAID{"Payment successful?"}
    PAID -- No --> FAIL["Payment failed / retry or cancel"]
    PAID -- Yes --> CONFIRM["Confirm booking"]
    RESERVE --> CONFIRM
    CONFIRM --> ASSIGN["Automatic or manual worker assignment"]
    ASSIGN --> WORKER["Worker receives assigned booking"]
    WORKER --> QR["Optional car QR verification"]
    QR --> START["Worker starts wash"]
    START --> CHECK["Checklist + before/after evidence where implemented"]
    CHECK --> COMPLETE["Mark booking Completed"]
    COMPLETE --> RECON["Reconcile payment / cash collection"]
    RECON --> FEEDBACK["Customer rating / review"]
    FEEDBACK --> COMPLAINT["Optional complaint"]
```

## 6. Membership lifecycle

``` mermaid
flowchart TD
    A["Customer selects active verified car"] --> B["Find plans valid for car / society"]
    B --> C["Select plan + optional offer"]
    C --> D["Calculate validity + total wash count"]
    D --> E["Create Membership: Pending"]
    E --> F{"Payment workflow"}
    F -- Stripe / online --> G["Provider confirms payment"]
    F -- Offline --> H["Record offline payment"]
    G --> I{"Payment successful?"}
    I -- No --> PENDING["Remain pending / handle failed payment"]
    I -- Yes --> ACTIVE["Membership: Paid / Active"]
    H --> ACTIVE
    ACTIVE --> RESERVE["Reserve / schedule included washes"]
    RESERVE --> BOOKING["Customer booking uses membership"]
    BOOKING --> DONE["Completed booking consumes reserved wash"]
    DONE --> REMAIN{"Washes remaining and membership valid?"}
    REMAIN -- Yes --> RESERVE
    REMAIN -- No --> END["Expired / exhausted / cancelled availability"]
```

## 7. Worker creation, shift scheduling and booking assignment

``` mermaid
flowchart TD
    A["Admin creates Worker"] --> B["Verify / activate Worker"]
    B --> C["Assign Worker to Society IDs"]
    C --> D["Create Worker Shift"]
    D --> E["Select worker + society + date + start/end time"]
    E --> RANGE{"Single shift or date range?"}
    RANGE -- Range --> BULK["Create shifts for selected range"]
    RANGE -- Single --> SAVE["Save shift"]
    BULK --> SAVE
    SAVE --> BOOKING["Booking arrives for society / date"]
    BOOKING --> AUTO["Automatic assignment logic"]
    AUTO --> CHECK["Check active worker + society assignment + availability"]
    CHECK --> AVAILABLE{"Eligible worker available?"}
    AVAILABLE -- Yes --> ASSIGN["Assign worker automatically"]
    AVAILABLE -- No --> MANUAL["Admin manually assigns / reschedules"]
    MANUAL --> ASSIGN
    ASSIGN --> RECORD["Store workerId + assignment source/time/actor"]
    RECORD --> LIST["Worker sees booking in assigned jobs"]
    LIST --> PROGRESS["Worker updates task / payment progress within permissions"]
```

## 8. Worker wash execution and QR verification

``` mermaid
flowchart TD
    A["Worker opens assigned booking"] --> QRFLAG{"Car QR feature enabled?"}
    QRFLAG -- Yes --> SCAN["Scan customer car QR"]
    SCAN --> MATCH{"QR valid for assigned car / booking?"}
    MATCH -- No --> STOP["Stop / verification issue"]
    MATCH -- Yes --> START["Start work"]
    QRFLAG -- No --> START
    START --> EVIDENCE["Capture checklist / before-after evidence where implemented"]
    EVIDENCE --> WASH["Perform wash"]
    WASH --> COMPLETE["Set booking status: Completed"]
    COMPLETE --> PAYMENT["Reconcile cash / online payment"]
```

## 9. Attendance and GPS/geofence flow

``` mermaid
flowchart TD
    A["Worker opens attendance"] --> B["Server validates worker identity"]
    B --> C["Validate shift / company rules"]
    C --> GPSFLAG{"Location-based attendance enabled?"}
    GPSFLAG -- Yes --> GEO["Read device GPS coordinates"]
    GEO --> FENCE["Compare with configured society / worksite geofence"]
    FENCE --> GEOOK{"Location acceptable?"}
    GEOOK -- No --> REJECT["Reject or flag punch according to implementation"]
    GEOOK -- Yes --> PUNCH["Record punch-in / punch-out"]
    GPSFLAG -- No --> PUNCH
    PUNCH --> EVIDENCE["Store time, source, status and location evidence where available"]
    EVIDENCE --> REPORT["Admin reviews attendance report"]
```

## 10. Leave management workflow

``` mermaid
flowchart TD
    A["Worker submits leave request"] --> B["Enter date range / leave type / half-day / reason"]
    B --> C["Request status: Pending"]
    C --> D["Admin reviews request"]
    D --> DECISION{"Approve or reject?"}
    DECISION -- Approve --> APPROVED["Status: Approved"]
    DECISION -- Reject --> REJECTED["Status: Rejected + review note"]
    APPROVED --> PAYROLL["Apply applicable payroll treatment / deduction"]
    REJECTED --> END["Worker notified / request closed"]
    APPROVED --> END2["Leave record available for payroll"]
```

## 11. Payroll generation and payment

``` mermaid
flowchart TD
    A["Admin selects payroll period + workers"] --> B["Load salary and attendance / leave data"]
    B --> C["Calculate base pay"]
    C --> D["Calculate overtime"]
    D --> E["Calculate absence deductions + paid leave"]
    E --> F["Generate payroll Draft"]
    F --> G["Admin reviews and adjusts incentives / deductions"]
    G --> H{"Approve payroll?"}
    H -- No --> EDIT["Edit draft / recalculate"]
    EDIT --> G
    H -- Yes --> I["Status: Approved"]
    I --> J["Record salary payment + reference"]
    J --> K["Status: Paid"]
    K --> L["Worker views payslip"]
```

## 12. Complaint and support workflow

``` mermaid
flowchart TD
    A["Customer raises complaint"] --> B["Optionally link Booking"]
    B --> C["Save category / subject / description / evidence"]
    C --> D["Complaint status created"]
    D --> E["Admin reviews / investigates"]
    E --> F["Add messages / investigation details"]
    F --> G{"Resolution"}
    G -- Resolve --> H["Resolve / close complaint"]
    G -- Reject --> I["Reject complaint"]
    G -- Need more action --> E
    H --> END["Closed"]
    I --> END
```

## 13. Payment, checkout and refund lifecycle

``` mermaid
flowchart TD
    A["Booking / Membership / Wallet payment requested"] --> B["Create pending PaymentTransaction"]
    B --> C["Apply checkout lock / idempotency key"]
    C --> D{"Payment channel"}
    D -- Online --> E["Stripe / Aamarpay checkout"]
    D -- Offline --> F["Cash / UPI manual record"]
    E --> G["Provider callback / webhook"]
    F --> H["Verify manual payment record"]
    G --> I{"Verified result"}
    H --> I
    I -- Success --> J["Transaction: Paid"]
    I -- Failure --> K["Transaction: Failed"]
    J --> L["Update linked booking or membership to Paid / Active"]
    K --> M["Allow retry / failure handling"]
    L --> N{"Refund requested?"}
    N -- No --> END["Payment reconciled"]
    N -- Yes --> O["Create refund request: pending review"]
    O --> P{"Refund approved?"}
    P -- No --> Q["Reject refund request"]
    P -- Yes --> R["Process provider / manual refund"]
    R --> S["Save refund history + reference"]
    S --> T["Transaction: Refunded"]
```

## 14. Super Admin support mode

``` mermaid
flowchart TD
    A["Company Admin submits support request"] --> B["Select page + requested access + description"]
    B --> C["Super Admin reviews request"]
    C --> D{"Grant support access?"}
    D -- No --> REJECT["Reject / close request"]
    D -- Yes --> SESSION["Create support session"]
    SESSION --> MODE{"Access mode"}
    MODE -- View --> VIEW["Temporary page-level view access"]
    MODE -- View + Edit --> EDIT["Temporary page-level view/edit access"]
    VIEW --> WORK["Super Admin inspects company context"]
    EDIT --> WORK
    WORK --> ACTION["Support actions subject to sandbox/session behavior"]
    ACTION --> END["End support session"]
    END --> RESTORE["Restore normal company access"]
```

## 15. Inventory workflow

``` mermaid
flowchart TD
    A["Create Supplier"] --> B["Create Inventory Item / SKU"]
    B --> C["Configure category / unit / reorder level"]
    C --> D["Set Society Stock"]
    D --> E["Create Purchase Order"]
    E --> F["Add item lines + quantities"]
    F --> G["Receive / update stock"]
    G --> H["Write Inventory Ledger movement"]
    H --> I["Monitor stock / reorder level"]
```

## 16. Complete API request authorization pipeline

``` mermaid
flowchart TD
    A["Client request to /api/v1/*"] --> B["Authentication middleware"]
    B --> C{"JWT / session valid?"}
    C -- No --> X["401 / reject"]
    C -- Yes --> D["Validate role"]
    D --> E["Load company for non-Super Admin"]
    E --> F["Check company status / subscription context"]
    F --> G["Map route to company feature key"]
    G --> H{"Feature enabled?"}
    H -- No --> Y["Reject disabled feature"]
    H -- Yes --> I["Map route to Admin permission module"]
    I --> J{"Permission valid?"}
    J -- No --> Z["Reject unauthorized action"]
    J -- Yes --> K["Set companyId + optional society context"]
    K --> L["Execute route handler / business service"]
    L --> M["Read / write MongoDB"]
```

## 17. Database relationship overview (ER-style)

``` mermaid
erDiagram
    PLATFORM_PLAN ||--o{ COMPANY : assigned_to
    COMPANY ||--o{ USER : has
    COMPANY ||--o{ CUSTOMER : has
    COMPANY ||--o{ WORKER : employs
    COMPANY ||--o{ SOCIETY : contains
    ADMIN_ROLE ||--o{ USER : assigned_to
    SOCIETY ||--o{ FLAT : contains
    SOCIETY ||--o{ CAR : registers
    FLAT ||--o{ CAR : parks
    CUSTOMER ||--o{ CAR : owns
    SOCIETY ||--o{ WASH_SERVICE : configures
    SOCIETY ||--o{ PLAN : offers
    PLAN }o--o{ WASH_SERVICE : includes
    CUSTOMER ||--o{ MEMBERSHIP : purchases
    CAR ||--o{ MEMBERSHIP : covered_by
    PLAN ||--o{ MEMBERSHIP : selected_for
    OFFER ||--o{ MEMBERSHIP : applied_to
    CUSTOMER ||--o{ NEW_BOOKING : creates
    SOCIETY ||--o{ NEW_BOOKING : serves
    FLAT ||--o{ NEW_BOOKING : location
    CAR ||--o{ NEW_BOOKING : washed
    WASH_SERVICE ||--o{ NEW_BOOKING : selected
    MEMBERSHIP ||--o{ NEW_BOOKING : may_cover
    WORKER ||--o{ NEW_BOOKING : assigned
    WORKER ||--o{ WORKER_SHIFT : scheduled
    SOCIETY ||--o{ WORKER_SHIFT : hosts
    WORKER ||--o{ ATTENDANCE : records
    WORKER_SHIFT ||--o{ ATTENDANCE : relates_to
    WORKER ||--o{ LEAVE_REQUEST : submits
    WORKER ||--o{ PAYROLL : receives
    CUSTOMER ||--o{ PAYMENT_TRANSACTION : makes
    NEW_BOOKING ||--o{ PAYMENT_TRANSACTION : paid_by
    MEMBERSHIP ||--o{ PAYMENT_TRANSACTION : paid_by
    CUSTOMER ||--|| WALLET : has
    CUSTOMER ||--o{ COMPLAINT : raises
    NEW_BOOKING ||--o{ COMPLAINT : concerns
    COMPANY ||--o{ INVENTORY_ITEM : owns
    INVENTORY_ITEM ||--o{ INVENTORY_STOCK : stocked_as
    SOCIETY ||--o{ INVENTORY_STOCK : stores
    INVENTORY_ITEM ||--o{ INVENTORY_LEDGER : movement
    SOCIETY ||--o{ INVENTORY_LEDGER : location
```

> MongoDB references are Mongoose ObjectId references, not SQL-enforced
> foreign keys. Application logic and indexes enforce relationships and
> uniqueness.

## 18. Data model groups

``` mermaid
flowchart TB
    DB[("MongoDB")]
    DB --> CORE["Identity & SaaS"]
    DB --> LOCATION["Location & Vehicles"]
    DB --> BOOK["Booking & Membership"]
    DB --> HR["Worker Operations"]
    DB --> PAY["Payments & Wallet"]
    DB --> SUPPORT["Complaints / Offers / Inventory"]
    DB --> AUDIT["Settings / Support / Audit"]

    CORE --> C1["User · Customer · Worker"]
    CORE --> C2["Company · PlatformPlan · AdminRole"]
    LOCATION --> L1["Society · Flat · Car"]
    BOOK --> B1["NewBooking / Booking · WashService · Slot"]
    BOOK --> B2["Plan · Membership · Offer · Reminder"]
    HR --> H1["WorkerShift · Attendance"]
    HR --> H2["LeaveRequest · Payroll"]
    PAY --> P1["PaymentTransaction · PaymentDetails"]
    PAY --> P2["Wallet · AamarpayAttempt"]
    SUPPORT --> S1["Complaint · Referral · Coupon"]
    SUPPORT --> S2["InventoryItem · Supplier · Stock · Ledger · PurchaseOrder"]
    AUDIT --> A1["AppSettingsRecord · ActivityLog · AuditLog"]
    AUDIT --> A2["CompanySupportRequest · CompanySupportSession"]
    AUDIT --> A3["SuperAdminSession · LoginChallenge · LoginOtp · PasswordReset"]
```

## 19. API module map

``` mermaid
flowchart LR
    CLIENT["Web / Mobile Clients"] --> API["/api/v1"]
    API --> AUTH["auth"]
    API --> USER["user"]
    API --> SOC["societies / flats / cars"]
    API --> CUST["customers"]
    API --> SERVICE["services / slots / wash-services"]
    API --> PLAN["plans / memberships / offers"]
    API --> BOOK["bookings"]
    API --> WORK["workers"]
    API --> PAYMENT["payment"]
    API --> REPORT["reports"]
    API --> INVENTORY["inventory"]
    API --> COMPLAINT["complaints"]
    API --> SETTINGS["settings"]
    API --> ACTIVITY["activity"]
    API --> COMPANY["companies"]
    API --> UPLOAD["uploads"]
    API --> CRON["cron / booking-reminders"]
    AUTH --> DB[("MongoDB")]
    USER --> DB
    SOC --> DB
    CUST --> DB
    SERVICE --> DB
    PLAN --> DB
    BOOK --> DB
    WORK --> DB
    PAYMENT --> DB
    REPORT --> DB
    INVENTORY --> DB
    COMPLAINT --> DB
    SETTINGS --> DB
    ACTIVITY --> DB
    COMPANY --> DB
    UPLOAD --> DB
    CRON --> DB
```

## 20. Application route map

``` mermaid
flowchart TB
    ROOT["Applications"]
    ROOT --> ADMIN["Admin Web /dashboard"]
    ROOT --> CUSTOMER["Customer /customer"]
    ROOT --> WORKER["Worker /worker"]
    ROOT --> SUPER["Super Admin /dashboard/super-admin"]
    ROOT --> MOBILE["React Native — React Navigation"]

    ADMIN --> A1["Dashboard / Company"]
    ADMIN --> A2["Society / Flat / Car / Customers / Users"]
    ADMIN --> A3["Services / Plans / Memberships / Offers"]
    ADMIN --> A4["Bookings / Assignment"]
    ADMIN --> A5["Workers / Shifts / Attendance"]
    ADMIN --> A6["Leave / Payroll / Payments / Cash"]
    ADMIN --> A7["Reports / Inventory / Support / Settings"]

    CUSTOMER --> C1["Dashboard / Profile"]
    CUSTOMER --> C2["Society / Flat / Cars"]
    CUSTOMER --> C3["Book Service / Bookings / Status"]
    CUSTOMER --> C4["Memberships / Wallet / Transactions"]
    CUSTOMER --> C5["Support"]

    WORKER --> W1["Dashboard / Assigned Bookings"]
    WORKER --> W2["Attendance / Attendance Report"]
    WORKER --> W3["Leave / Payroll / Payslips"]
    WORKER --> W4["Cash Transactions / Profile"]

    SUPER --> S1["Companies / Admins / Plans"]
    SUPER --> S2["Subscriptions / Feature Access / Branding"]
    SUPER --> S3["Reports / Imports / Support / Audit / Security"]

    MOBILE --> M1["Customer screens — feature gated"]
    MOBILE --> M2["Worker screens — feature gated"]
    MOBILE --> M3["Profiles / Company details"]
```

## 21. Status lifecycle reference

``` mermaid
flowchart LR
    subgraph Booking["Booking status"]
        BP["Pending"] --> BC["Confirmed"] --> BI["InProgress"] --> BD["Completed"]
        BP --> BX["Cancelled"]
        BC --> BX
    end
    subgraph Payment["Payment status"]
        PP["Pending"] --> PD["Paid"]
        PP --> PF["Failed"]
        PD --> PR["Refunded"]
    end
    subgraph Membership["Membership status"]
        MP["Pending"] --> MA["Active"] --> ME["Expired"]
        MP --> MC["Cancelled"]
        MA --> MC
    end
    subgraph Payroll["Payroll status"]
        D["Draft"] --> A["Approved"] --> P["Paid"]
    end
    subgraph Verification["Society / Flat / Car verification"]
        VP["PENDING"] --> VV["VERIFIED"]
        VP --> VR["REJECTED"]
    end
```

## 22. Integrations and verification boundaries

``` mermaid
flowchart TD
    APP["Application business workflow"] --> PAY["Payment provider integration"]
    APP --> OTP["Email / OTP delivery"]
    APP --> FILE["Uploads"]
    APP --> GPS["GPS / Geofence"]
    APP --> QR["QR scan / verification"]
    APP --> SCHED["Cron / reminders"]

    PAY --> LIVEPAY["Requires live credential + webhook / refund testing"]
    OTP --> LIVEOTP["Requires live delivery verification"]
    FILE --> LIVEFILE["Requires deployed storage / upload verification"]
    GPS --> LIVEGPS["Requires real-device location testing"]
    QR --> LIVEQR["Requires end-to-end scan / evidence validation"]
    SCHED --> LIVESCHED["Requires production scheduler reliability testing"]
    APP --> TENANT["Tenant isolation"]
    TENANT --> LIVETENANT["Requires dedicated MongoDB deployment verification"]
    APP --> BILLING["SaaS billing / support sandbox"]
    BILLING --> LIVEBILL["Requires production automation / parity verification"]
```

## 23. Operational handover checklist

``` mermaid
flowchart TD
    A["Prepare deployment handover"] --> B["Company name / domain / branding"]
    B --> C["Enabled feature keys + active plan + limits"]
    C --> D["Admin role-to-permission matrix"]
    D --> E["Initial societies / flats"]
    E --> F["Wash services / prices / duration"]
    F --> G["Membership plans / offers"]
    G --> H["Workers / society assignments / shifts"]
    H --> I["Payment providers + environments"]
    I --> J["Notification + upload configuration"]
    J --> K["Backup / restore owner"]
    K --> L["Support escalation + on-call owner"]
    L --> DONE["Handover pack ready"]
```

## 24. Important implementation boundaries

-   The diagrams describe behavior documented from the current
    repository implementation.
-   MongoDB references are ObjectIds with Mongoose `ref`; they are not
    SQL foreign-key constraints.
-   Feature entitlement is limited by both the company's feature
    configuration and its assigned plan.
-   Admin permission checks distinguish read access (`view`/`manage`)
    from mutations (`manage`).
-   Items identified as verification gaps require live environment,
    provider, device, or deployment testing.
-   Never place passwords, OTPs, Stripe secrets, JWT secrets, or MongoDB
    credentials in handover documents or source control.
