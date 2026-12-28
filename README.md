Launch se pehle priority
Vercel par photos persist nahi hongi — P0 if Vercel is your production host
Upload service VERCEL environment mein local image writes ko reject karti hai, aur static images local filesystem se serve hote hain. Isse profile photos, attendance selfies ya service evidence upload nahi honge / reliably available nahi rahenge.
Solution: Durable object storage (S3-compatible, Cloudinary, etc.) par migrate karein; upload/download permissions, retention, backup aur staging test add karein. Evidence: imageUpload.service.ts, imageStorage.ts, server vercel.json.

Worker no-show/assignment recovery scheduled job par depend karta hai — P0 if Vercel/serverless
Expired assignments aur no-show par reassignment setInterval se chalti hai; Vercel config mein cron booking reminders ke liye hai, reassignment ke liye nahi. Serverless instance ko continuously alive maan kar scheduled work rely karna unsafe hai.
Solution: Reassignment aur sandbox cleanup ke liye authenticated cron/queue worker use karein; job idempotent ho, distributed lock ho, failures alert hon aur missed runs recover ho saken. Evidence: server.ts, routes/index.ts.

Concurrent duplicate bookings ka race risk — P1
Same customer/car/date duplicate booking pehle query se check hoti hai, phir baad mein booking create hoti hai. Concurrent requests dono check pass karke duplicate records bana sakti hain. Customer availability mein virtual slots bhi hain; woh atomic database slot hold nahi karte.
Solution: Booking create ko atomic/transactional reserve flow banayein; idempotency key aur suitable unique constraints design karein. Different cars ke liye workers/capacity khatam ho to “confirmed” impression na dein—customer ko clearly “awaiting assignment” ya waitlist dikhayein. Evidence: booking.service.ts, bookingAvailability.utils.ts.

Customer ko worker assign na ho, phir bhi booking record ban sakta hai — P1
Code mein worker auto-assignment fail ho sakti hai aur booking baad mein admin assignment ke liye reh sakti hai. Operationally customer ko service date par worker na mile to complaint aur refund risk hai.
Solution: Booking response/UI mein assignment state aur ETA clearly dikhe; cutoff time par unassigned queue alert, backup worker workflow aur customer approval/refund/reschedule options hon. Agar business “no worker, no booking” chahta hai, capacity ko booking time par reserve karein. Evidence: booking.service.ts, booking assignment rules.

Notification delivery guaranteed nahi hai — P1
Email failure log hota hai; push mein pending/failed status record hota hai, par automatic retry worker/outbox flow repository mein confirm nahi hua. Customer ko assignment, delay ya payment update miss ho sakti hai.
Solution: Durable notification outbox + exponential retry + dead-letter queue, delivery dashboard, stale-token cleanup aur email/SMS/push fallback implement karein. Booking/payment save aur notification enqueue ko consistent rakhein. Evidence: notification.service.ts, README notification status.

Payment providers ke live flows abhi launch sign-off nahi hain — P1
Stripe ke webhook signature verification aur idempotent payment logic ke code/tests hain—yeh achha foundation hai. Lekin docs ke mutabik AamarPay sandbox par hai, aur live Stripe/refund/settlement verification pending hai.
Solution: Production se pehle staging mein successful, failed, duplicate, delayed webhook, partial/full refund, chargeback aur cash/UPI settlement scenarios run karein. Daily gateway-vs-ledger reconciliation report, unresolved mismatch alerts aur admin review flow rakhein. Evidence: stripe.controller.ts, stripe.service.ts, known verification gaps.

Vehicle/evidence images ki privacy aur retention define karni hai — P1
Images static public URLs se serve hote hain. Random filenames access guess karna mushkil banaate hain, lekin link milne par image ko public hone se nahi rokte—yeh especially worker selfie ya vehicle damage evidence ke liye privacy risk hai.
Solution: Sensitive photos private storage mein rakhein; authorized/signed access, retention/deletion policy, audit access aur consent add karein. Public profile image aur service evidence ko alag access policy dein. Evidence: app.ts.










Trial wash free hoga; customer sirf apni society ka fixed travel fee dega. Fee Society settings mein set hogi aur booking se pehle alag dikhai jayegi.
Travel fee service ke baad cash mein collect hogi. Customer no-show hua to admin case-by-case review karega.
Har society ke liye admin existing wash services mein se ek fixed basic trial wash choose karega.
Trial booking service date se 4 calendar days pehle karni hogi (India time).
Trial limit: verified phone par ek baar aur vehicle registration par ek baar, chahe customer naya account banaye.
Ek waqt mein ek pending trial hi allowed; wash complete hone par trial consume hoga. Cancel/no-show ke baad retry admin review se decide hoga.
Trial booking worker ke bina bhi accept hogi. Admin ke Free Trial Bookings page se manually assign karega—Trial Workers pehle dikhेंगे, zarurat par regular society worker bhi assign kar sakega.
Customer ko trial apni society ke liye tab dikhega jab wahan active membership plan nahi hai. Trial complete hone ke baad admin plan activate karega; uske baad naye trials band, lekin pehle se booked trials valid rahenge.
Worker schedule mein trial booking ka badge dikhna chahiye.
Implementation abhi start nahi ki—jaise aapne kaha, pehle requirements Q&A se finalize karenge. Verified phone enforcement ka current auth flow implementation shuru karte waqt check karna hoga.

------------------
Mujhe existing React Native mobile app ka UI aur animations polish karna hai, taaki app dekhte hi premium car-wash service booking app lage. App abhi working hai—existing features aur behavior ko preserve karna sabse important hai.

## Goal
App ke Customer aur Worker experiences me car-wash visual identity consistently laao: cars, wash bay, water, foam, shine, service-related icons aur status visuals. UI modern, polished, readable aur mobile-friendly ho.

## Pehle inspect karo
- Mobile app ke screens, navigation, shared components, theme, existing animations, assets aur tests inspect karo.
- Repository ke relevant instruction files padho.
- Existing implementation aur reusable components ko samjho; duplicate UI/motion helpers mat banao.
- Git status check karo aur existing user changes ko preserve karo.
- Implementation se pehle batana: kaunse screens/files change honge aur proposed UI approach kya hai. Agar scope ya visual direction ke liye zaroori decision ho, pehle mujhse poochho.

## Visual direction
- Consistent car-wash theme banao: deep teal/navy, clean white, water-blue accents, subtle gradients, soft highlights aur rounded cards.
- Cars, wash bay, water droplets, foam aur sparkle visuals ko app me consistent illustration style me use karo.
- Existing assets pehle check karo. New assets ki zaroorat ho to pehle batao; placeholder/fake remote images ya copyrighted assets use mat karo.
- Existing installed tools se lightweight 2.5D visual effect banao—layered artwork, gradients, shadows, bubbles, water streaks, shine aur transforms. True 3D rendering/modeling ka daawa mat karo.
- UI informative aur usable rahe; animation content ko obscure ya delay na kare.

## Screens to cover

### Common
1. Splash/onboarding: car-wash identity aur subtle car/water motion.
2. Login/signup/OTP: polished form layout, focus/validation/loading feedback.
3. Notifications: clear status visuals aur notification se relevant screen par navigation.
4. Profile/settings: consistent cards, save/edit feedback aur accessible controls.
5. Shared loading, empty, offline, error aur success states.

### Customer
6. Home dashboard: car-wash hero/banner, upcoming booking, quick actions aur customer cars shortcut.
7. Society/flat/car management: clear steps, relevant icons/illustrations aur add/edit states.
8. Car selection: Sedan/SUV/Hatchback jaise types ke visuals; selected state clear ho.
9. Service selection: exterior/interior/full wash/membership ke service-specific cards.
10. Booking flow: Car → Service → Date & time → Confirm; clear step indicator aur selected states.
11. Booking confirmation: readable summary aur short success animation.
12. My bookings/detail: upcoming/history sections aur truthful booking-status timeline.
13. Memberships/offers: readable plan cards, benefits aur purchase feedback.
14. Payment/wallet/invoice: payment states aur action feedback.
15. Support/chat: empty/loading/error states aur message-send feedback.
16. Review/rating: rating interaction aur submission confirmation.

### Worker
17. Dashboard: today’s jobs, job summaries aur schedule shortcut.
18. Jobs list/details: service-specific car visuals, clear status badges aur accessible actions.
19. Job progress: existing prepare/work/timeline behavior ko preserve karte hue status ko clear dikhana.
20. Location verification: success/error states ko understandable tareeke se dikhana; existing custom error bottom sheet behavior ko preserve karna.
21. Attendance, leave, payroll, cash transactions aur payslips: consistent layouts, date/action feedback aur readable status.
22. Worker memberships/feedback: customer ratings aur comments ko clearly present karna.

## Animation guidance
- Buttons/cards par restrained press feedback; tab/screen transitions smooth rakho.
- Lists me subtle staggered entrance use karo, lekin long lists par har item animate mat karo.
- Car banner me optional slow float, bubbles/water movement aur ek subtle shine pass use kar sakte ho.
- Booking success par short check/sparkle effect.
- Branded car loader sirf relevant loading cases me; loading complete hone par stop hona chahiye.
- Wash progress animation ko sirf actual booking/job status ke saath dikhana—fake progress ya misleading status mat dikhana.
- Reduced-motion preference ko honor karo; reduced motion enabled ho to looping/large movements ko static ya minimal rakho.
- Performance, battery, accessibility labels, touch targets aur Android/iOS behavior ka dhyan rakho.

## Constraints
- Existing API contracts, request/response shapes, backend behavior, navigation routes, Redux state, persisted keys, permissions aur business logic ko mat badlo.
- Naya npm package/native dependency add mat karo bina approval ke.
- Existing shared theme/components/motion utilities ko reuse karo; duplicate abstractions mat banao.
- User-facing text localization/conventions ke mutabiq rakho.
- UI-only task ko backend/schema changes me expand mat karo.
- Existing functionality ko sirf unused lagne ki wajah se remove mat karo.

## Implementation and verification
- Changes ko logical, reviewable steps me implement karo; poori app ko ek giant rewrite mat banao.
- Har touched screen par loading, empty, success aur error states relevant hon.
- Related focused tests update/add karo. Existing motion, reduced-motion, navigation aur UI tests run karo; phir lint/typecheck ya project ke relevant checks chalao.
- Final diff inspect karke unrelated changes hatao—user ke pre-existing changes ko nahi.
- Agar complete app-wide work ek turn me safely finish na ho, implemented screens aur remaining screens clearly list karo; incomplete work ko complete batakar present mat karo.

## Final response
Summary do:
- Kya UI/animations badle aur kyun.
- Kaunse screens/files cover hue.
- Kaunse tests/checks chale aur results.
- Kya manual device verification abhi baaki hai.
- Confirm karo ki API contracts, backend/schema, dependencies aur unrelated files unchanged rahe.
------------------------

**Task: Fix Date Range Booking – Frontend & Backend**

Audit the entire software and fix all forms/modules wherever a date-range option exists.

**Requirements:**
1. Date-range bookings must create **only ONE booking record** with `startDate` and `endDate`, regardless of the number of days selected.
2. Do not generate separate daily entries or multiple bookings for a single date-range booking.
3. Apply this fix consistently across both frontend and backend, including database storage.
4. Only forms that actually support date-range selection should follow this logic.
5. Single-day booking forms must remain unchanged and continue working with their existing single-date logic.
6. **Do not modify existing business logic, workflows, UI, APIs, roles, or navigation.** Only fix duplicate/multiple entries generated by date-range bookings.

Audit all relevant modules and ensure the fix works consistently without breaking existing functionality.

------------

Task 2 : 
### Single Wash Booking – Date Selection & Validation

- Single Wash customers can book only **one day at a time**.
- Remove date-range selection (Start Date / End Date) from all Single Wash booking forms.
- Allow selection of only a single booking date.
- Customers can book up to **3 days in advance** (Today + Next 3 Days).
- Disable all dates beyond the 3-day advance booking limit.
- Keep date-range booking functionality unchanged for services that support multi-day bookings.
- Do not modify any existing booking flow, business logic, APIs, UI, or other functionality except the specified date-selection and validation changes.
Done
--------------

Task 3 :

### Admin Module – All Bookings – Membership List

In the Admin Module → All Bookings tab:

- Group the Membership List **customer-wise** instead of displaying all bookings as a flat list.
- Display each customer as a separate group.
- Show the total number of bookings for each customer.
- Allow Admin to expand a customer group to view all bookings associated with that customer.
- Keep existing booking details, filters, search, actions, and booking workflows unchanged.

**Goal:** Admin should easily identify each customer's total bookings and view their individual booking records without changing existing functionality.



do actual implemention ... not only audit/vairifacition......
-------
TASK 4 :
### Admin Module – All Bookings – Customer-wise Membership Grouping

In the Admin Module → All Bookings tab, improve the Membership List to display bookings customer-wise instead of showing a flat list with only car names.

**Required Changes:**

1. Group all Membership bookings customer-wise.
2. Display each customer as a separate expandable group.
3. Show the **Customer Name** prominently in each group.
4. Display the total number of bookings associated with each customer.
5. Show the associated **Car Name / Vehicle Details**.
6. On expanding a customer group, display all bookings made by that customer.
7. Each booking must clearly display its booking date / date range and booking status.
8. Ensure Admin can easily identify which customer booked which vehicle and how many bookings they have made.

**Important Instructions:**
- Do not display only car names; Customer Name must be clearly visible.
- Preserve existing booking details, filters, search, actions, APIs and booking workflows.
- Do not change existing business logic or unrelated functionality.
- Implement customer-wise grouping without breaking existing functionality.

**Goal:** Admin should be able to quickly identify every customer's bookings, associated vehicles and total booking count from the All Bookings tab.
---------------------
TASK 5 :

### Admin Module – Booking Assignment – Pending Tasks Visibility & UI Improvement

Currently, Admin cannot easily understand which booking tasks are assigned and which are still pending.

**Required Changes:**

1. Display booking assignment summary clearly:
   - Total Tasks
   - Assigned Tasks
   - Pending Tasks

2. Example: If there are 10 total tasks and 3 are assigned, show:
   - Total: 10
   - Assigned: 3
   - Pending: 7

3. **Show Pending Task Dates:** Admin must be able to see exactly which dates still have pending assignments directly in the summary card.

4. Clearly distinguish assigned and pending tasks using visual indicators.

5. Make pending dates and task counts easy to identify without opening each booking individually.

6. Improve the overall Booking Assignment UI so Admin can immediately understand:
   - What needs to be assigned?
   - How many tasks are pending?
   - Which dates have pending tasks?
   - Which tasks are already assigned?

**Important:**
- Do not change existing assignment logic, worker allocation, booking workflows or APIs.
- Preserve all existing functionality.
- Focus only on improving UI clarity and pending-task visibility.

**Goal:** Admin should immediately know what action is required and which dates still need worker assignments, without confusion.


-----------------------
TASK : 7


### Admin Module – Booking Assignment – UI & Pending Task Visibility

Currently, Admin cannot easily identify which booking tasks are assigned, which are pending, and which dates still require worker assignments. Improve the Booking Assignment UI to make the entire process clear and actionable.

**Required Changes:**

1. **Booking Assignment Summary**

   Display the following information clearly:
   - Total Tasks
   - Assigned Tasks
   - Pending Tasks

   Example:
   - Total: 10
   - Assigned: 3
   - Pending: 7

2. **Pending Task Dates**
   - Display exactly which dates still have pending assignments directly on the summary card.
   - Admin should not need to open individual bookings to identify pending dates.

3. **Dynamic Assignment Status & Card Colors**

   Automatically update the summary card's color based on the actual assignment status:

   - **Green – Completed:** All tasks are assigned and no pending dates remain.
   - **Warning/Orange – Pending:** Some tasks are assigned, but some are still pending.
   - **Not Started:** No tasks have been assigned yet.

4. **Clear Visual Indicators**
   - Clearly distinguish assigned and pending tasks.
   - Make task counts, pending dates and assignment status easy to understand.
   - Ensure Admin can immediately identify which tasks require action.

5. **Admin Experience**

   The UI should clearly communicate:
   - How many total tasks exist?
   - How many tasks are assigned?
   - How many tasks are pending?
   - Which exact dates are pending?
   - Is the booking assignment completed or still in progress?

**Important Instructions:**
- Calculate all counts and statuses using actual assignment data.
- Card colors must update dynamically when assignment status changes.
- Do not change existing assignment logic, worker allocation, booking workflows or APIs.
- Preserve all existing functionality.
- Focus only on UI improvements and better visibility of assignment status.

**Goal:** Admin should understand the complete booking assignment status at a glance and immediately know which dates and tasks still require action, without any confusion.

---------------
TASK 8

### Admin Module – Membership List – Availability Count & UI Improvement

Currently, the Membership List displays an incorrect Available count, causing confusion for Admin.

**Required Changes:**

1. Fix the Available count calculation based on actual membership booking data.

2. Example:
   - Total Membership: 30
   - Completed: 2
   - Scheduled: 28
   - Available: **2/30**

3. Available count must represent:

   `Available = Total Membership - Completed Membership`

4. Scheduled bookings must not be treated as completed or reduce the available count.

5. Display the following information clearly:
   - Total Membership
   - Completed
   - Scheduled
   - Available

6. Improve the Membership List UI with clear visual indicators so Admin can immediately understand membership usage and remaining availability.

**Important:**
- Verify and fix the calculation in both frontend and backend wherever applicable.
- Use actual membership data; do not hardcode counts.
- Preserve existing membership logic, booking workflows, APIs and functionality.
- Do not modify unrelated modules.

**Goal:** Admin should immediately understand how many membership services are completed, scheduled and still available without confusion.

-----------------

TASK 9 :
### Membership Plan – Duration-Based Date Calculation (Admin & Customer)

**1. Admin Module – Add Membership Plan**
- Remove Start Date / End Date selection from membership plan creation.
- Admin should enter only the **Number of Days** (e.g. 30 Days, 60 Days, 90 Days).
- Save the membership duration in the backend.

**2. Customer Module – Purchase Membership**
- Customer should select only the **Membership Start Date**.
- Remove End Date selection completely.
- Automatically calculate the End Date using the membership duration stored in the backend.

**3. Automatic End Date Calculation – Example**

If:
- Membership Duration: 30 Days
- Customer Selected Start Date: 25/12/2026

Then:
- Start Date: 25/12/2026
- End Date: 24/01/2027 (automatically calculated, including the start date as Day 1).

The customer must not manually select or modify the End Date.

**4. Backend Requirements**
- Store membership duration in days.
- Calculate and save Start Date and End Date automatically on the server.
- Backend calculation must use the actual membership plan duration, not a frontend-provided End Date.
- Ensure date calculations are consistent across frontend and backend.

**Important Instructions:**
- Apply this change wherever membership plans are created or purchased.
- Preserve existing membership pricing, booking, payment and activation workflows.
- Do not change unrelated business logic, APIs or functionality.
- Do not introduce date-range selection in membership forms.

**Goal:** Admin defines membership duration in days, customer selects only the Start Date, and the system automatically calculates the End Date based on the purchased membership duration.

----------------

TASK 10 :
### Mobile App – New Features & Booking Improvements

Implement the following features in the Customer and Worker mobile apps without breaking existing functionality.

**1. Active Memberships – New Page**
- Create a new page to display all active memberships.
- Show which customer's car has an active membership.
- Display Car Name, Vehicle Number, Membership Plan, Start Date, End Date and Membership Status.
- Make it easy to identify how many cars currently have active memberships.

**2. Car Details – QR Code**
- Display the car's QR Code at the top of the Car Details page.
- QR Code should be clearly visible and easily accessible.
- Use the existing car QR code and related functionality.

**3. Change Password – Customer & Worker**
- Allow both Customers and Workers to change their passwords directly from the mobile app.
- Provide Current Password, New Password and Confirm Password fields.
- Implement proper validation and secure backend integration.

**4. Customer Side – Single Car, Single Wash Booking**
- A customer can book only one wash for the same car on the same date.
- Prevent duplicate wash bookings for the same car on the same day.
- Apply proper frontend and backend validation.
- Different cars should be allowed to have separate bookings on the same date.

**5. Advance Membership Booking**
- Allow customers to schedule membership bookings in advance.
- Support future booking dates according to the existing membership validity and booking rules.
- Ensure advance bookings are properly saved and reflected in the booking and membership management modules.

**Important Instructions:**
- Implement changes in the existing mobile app and backend wherever required.
- Preserve existing roles, permissions, APIs, booking workflows and business logic.
- Do not break existing functionality.
- Do not modify unrelated UI or modules.
- Ensure all new features work correctly for both Customer and Worker roles wherever applicable.

**Goal:** Improve membership visibility, vehicle identification, account security and booking flexibility while maintaining the existing application flow.

--------------

TASK 11 :
### Global Error Handling – Web & Mobile Applications

Implement a centralized error display system across the entire software.

**1. Web Application**
- Identify all places where inline validation errors, API errors or other error messages are currently displayed.
- Replace all inline error messages with the existing **Custom Alert** component.
- Display errors consistently through Custom Alert instead of showing error text below inputs or inside forms.

**2. Mobile Application**
- Identify all inline error messages across every screen and form.
- Replace inline error displays with the existing **Bottom Sheet** component.
- All validation errors, API errors and other error messages must appear inside the Bottom Sheet.

**3. Global Implementation**
- Apply consistently across all modules, screens, forms and components.
- Use centralized error handling wherever possible.
- Preserve existing error messages and validation conditions; only change how errors are displayed.
- Ensure multiple errors are handled properly without overlapping alerts or bottom sheets.

**Important Instructions:**
- Reuse existing Custom Alert (Web) and Bottom Sheet (Mobile) components.
- Do not create duplicate components.
- Do not change validation logic, API responses, business logic or application workflows.
- Do not modify success messages or unrelated UI elements.
- Ensure no inline error messages remain anywhere in the applications.

**Goal:** Provide a consistent, clean and professional error-handling experience across both Web and Mobile applications.

do actual implemention ... not only audit/vairifacition......

---------


TASK 12 :

### Web & Mobile – Notification System – Recipient-Based Filtering & UI Improvement

Improve the notification system across the entire Web and Mobile applications to ensure notifications are delivered only to their intended recipients and displayed with sufficient details.

**1. Notification Recipient Validation (Priority)**

- A notification must be delivered and visible **only to the user for whom it was generated**.
- Do not show another customer's, worker's or admin's personal notifications to unrelated users.
- Apply proper user ID, role and recipient-based filtering.
- Ensure notification visibility is validated at the backend/API level, not just on the frontend.
- Prevent users from accessing other users' notifications by manipulating API parameters.
- Maintain correct notification ownership across Customer, Worker and Admin modules.

**2. Notification Title & Description Improvement**

- Display the notification title clearly and prominently.
- Provide meaningful and descriptive notification messages instead of short or unclear text.
- Show complete descriptions without unnecessary truncation.
- Include relevant information wherever available:
  - Booking ID / Booking Details
  - Customer Name
  - Worker Name
  - Vehicle Name / Number
  - Booking Date / Date Range
  - Assignment Status
  - Membership Details
  - Payment Status

**3. Notification UI Improvement**

- Improve notification cards, spacing, typography and readability.
- Clearly distinguish read and unread notifications.
- Display relevant date/time information.
- Make notifications understandable without opening the related module.
- Maintain consistent notification UI across Web and Mobile apps.

**4. Important Instructions**

- Audit all existing notification triggers and delivery mechanisms.
- Fix incorrect recipient mapping wherever it exists.
- Use actual database and notification data; do not generate fake or hardcoded details.
- Preserve existing notification triggers, APIs, read/unread functionality and navigation actions.
- Do not break existing role-based permissions or workflows.
- Do not modify unrelated business logic.

**Goal:** Every notification must reach only its intended recipient. Users should see only their own relevant notifications and immediately understand WHO, WHAT and WHICH booking or activity the notification is about.
----------------

TASK 13
### Worker App – Membership & Single Wash – Cash Collection Confirmation

Currently, the booking amount is not displayed on the Worker side for Membership and Single Wash tasks.

**1. Display Booking Amount**
- Show the booking amount on Worker App for both Membership and Single Wash bookings.
- Display the amount **only when the customer selected Cash Payment**.
- If the customer selected Online Payment, do not display the cash collection amount.
- Use the actual booking/payment data from the backend.

**2. Cash Collection Confirmation Before Task Completion**

When a Worker clicks **Mark as Done / Complete Task** for a cash-payment booking:

- Open a confirmation Bottom Sheet modal.
- Display the booking amount clearly.
- Ask the Worker: **"Have you collected the cash payment from the customer?"**
- Provide two options:
  - **Yes, Cash Collected**
  - **No, Not Collected**

**3. Task Completion Validation**
- If Worker selects **Yes**: Save cash collection confirmation and allow the task to be marked as Done.
- If Worker selects **No**: Do not complete the task. Keep it pending and allow the Worker to collect payment later.
- Do not allow task completion without cash collection confirmation for cash-payment bookings.

**4. Online Payment Bookings**
- Do not show cash collection confirmation for online-paid bookings.
- Allow task completion through the existing workflow.

**Important Instructions:**
- Implement required frontend and backend validations.
- Store cash collection confirmation against the relevant booking/task.
- Prevent bypassing the confirmation through API calls.
- Preserve existing payment, booking and worker assignment workflows.
- Reuse the existing Bottom Sheet component.
- Do not modify unrelated functionality.

**Goal:** Worker must confirm cash collection before completing any cash-payment task, while online-payment tasks continue working through the existing flow.


--------------
TASK 14

### Worker Module – Cash Transactions – Worker-Specific Transaction Filtering

In the Worker Module, the Cash Transaction List must display only transactions performed by the currently logged-in worker.

**Required Changes:**

1. Show only cash transactions associated with the logged-in worker.
2. Do not display transactions performed by other workers or Admin.
3. Apply worker-specific filtering on both Web and Mobile applications.
4. Implement filtering at the backend/API level, not just frontend filtering.
5. Ensure workers cannot access another worker's transaction data by manipulating API parameters.
6. Preserve existing transaction details, filters, search, pagination and transaction workflows.

**Important Instructions:**
- Identify the logged-in worker using the authenticated user/session.
- Apply proper role-based authorization.
- Admin transaction visibility and existing Admin functionality must remain unchanged.
- Do not modify unrelated modules or business logic.

**Goal:** Every worker should see only their own cash transaction history across both Web and Mobile applications.

----------------
TASK 15



### Customer App – Delete Account (Soft Delete)

Implement a **Delete Account** option in the Customer Mobile App.

**Required Changes:**

1. Add a Delete Account option in the Customer Profile / Account Settings page.
2. Before deletion, show a confirmation Bottom Sheet explaining the action.
3. On confirmation, send the delete request to the backend.
4. Implement **Soft Delete only** on the server:
   - Do not permanently delete the customer record.
   - Update the customer's account status to `deleted` or an equivalent soft-delete flag.
   - Preserve all historical bookings, memberships, payments and transaction records.
5. Prevent deleted customers from logging in or accessing protected APIs.
6. Ensure deleted accounts are excluded from active customer lists and normal customer operations.
7. Maintain historical records for Admin and reporting purposes.

**Important Instructions:**
- Soft delete must be handled and enforced on the backend.
- Do not physically delete customer data from the database.
- Do not delete related booking, membership or payment records.
- Preserve existing Admin access to historical records.
- Do not affect Worker or Admin accounts.
- Do not modify unrelated functionality.

**Goal:** Customers can request account deletion from the mobile app while their historical data remains safely preserved on the server.

--------------
TASK 16
### Offers & Ads – Admin Management & Customer Mobile App Integration

Implement an Offers & Ads feature that allows Admin to publish promotional content and display it to customers through the Mobile App.

**1. Admin Module – Offers & Ads Management**
- Admin can add, edit, activate, deactivate and manage Offers & Ads.
- Support promotional images, title, description and relevant offer details.
- Only active and published Offers & Ads should be visible to customers.

**2. Customer App – Offers & Ads Page**
- Add an Offers & Ads page in the Customer Mobile App.
- Display all active offers and advertisements published by Admin.
- Highlight the Offers & Ads tab/page only when at least one active offer or advertisement is available.
- If no active Offers & Ads exist, do not highlight the page.

**3. Automatic Popup Modal**
- When a customer opens the app, automatically display the available Offers & Ads in a popup modal.
- Show each published advertisement only once per customer.
- Once the customer closes or dismisses an advertisement, do not force-show that same advertisement again.
- If Admin publishes a new advertisement, it should be eligible to appear once to the customer.
- Allow customers to close the popup using a clearly visible Close (X) button.
- Do not repeatedly show the same advertisement during app navigation or every time the app opens.

**4. Customer Settings – Hide Offers & Ads**
- Add a new toggle in Customer App Settings:
  **Hide Offers & Ads**
- Default: OFF.
- When ON:
  - Do not display automatic Offers & Ads popup modals.
  - Hide promotional popup notifications for that customer.
- When OFF:
  - Allow eligible active advertisements to appear according to the once-per-customer display rules.
- Save this preference in the backend against the customer's account so it persists across devices and sessions.

**5. Backend Requirements**
- Store advertisement details and active/inactive status.
- Track which customer has already viewed or dismissed each advertisement.
- Maintain individual customer visibility preferences.
- Ensure popup display rules are enforced correctly.
- Handle newly published advertisements independently of previously viewed advertisements.

**Important Instructions:**
- Implement across Admin Web and Customer Mobile App.
- Use actual published advertisement data; do not hardcode content.
- Preserve existing app navigation, authentication and business logic.
- Do not show inactive, unpublished or expired advertisements.
- Reuse existing UI components wherever possible.
- Do not modify unrelated functionality.

**Goal:** Admin can manage promotional campaigns, customers can discover active offers inside the app, advertisements appear automatically only once per customer, and customers have full control to hide promotional popups through Settings.

-----------------
TASK 17 :

### Admin Module – Announcement & Notification Management

Create a new **Notification / Announcement Management** page in the Admin Web Panel, allowing Admin to send announcements and notifications to Customers and Workers.

**1. Admin – Create Announcement**

Provide the following options:
- Notification Title
- Notification Description / Message
- Recipient Type:
  - All Users
  - Customers Only
  - Workers Only
- Send Notification button.

**2. Recipient Selection Logic**

- **All Users:** Send the announcement to all active Customers and Workers.
- **Customers Only:** Send the announcement exclusively to Customers.
- **Workers Only:** Send the announcement exclusively to Workers.
- Ensure Customers never receive Worker-specific announcements and vice versa.

**3. Customer & Worker Apps**

- Display received announcements in the existing Notification section.
- Show notification title, complete description and sent date/time.
- Maintain individual read/unread status for each recipient.
- Users should see only notifications intended for their account and role.

**4. Admin – Announcement History**

- Display previously sent announcements in a list.
- Show title, message, recipient type, sent date/time and delivery information.
- Show recipient count and delivery status wherever supported.
- Allow Admin to view announcement details.

**5. Backend Requirements**
- Implement proper recipient filtering using user IDs and roles.
- Store announcements and recipient-wise notification records.
- Ensure notification delivery and read/unread status are tracked individually.
- Prevent duplicate delivery.
- Use the existing notification infrastructure wherever possible.

**Important Instructions:**
- Implement Admin Web UI and backend integration.
- Integrate with existing Customer and Worker notification systems.
- Preserve existing booking-related notifications and notification triggers.
- Do not mix Admin announcements with unrelated user notifications.
- Do not modify existing business logic or unrelated functionality.

**Goal:** Admin should be able to send one announcement to everyone or target Customers and Workers separately, with proper recipient control and delivery tracking.



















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