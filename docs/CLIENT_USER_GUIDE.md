# Car Wash Booking System - Client User Guide

Yeh guide web application ko access karne, roz ke operations chalane, aur records ke Create, Read, Update, Delete (CRUD) flow ko samajhne ke liye hai. Menu aur actions user role, company permissions, aur enabled features ke hisaab se alag ho sakte hain.

## 1. Application access

- [Web application](https://car-washing-booking-system-client.vercel.app/)
- [Company Admin / Worker sign-in](https://car-washing-booking-system-client.vercel.app/login)
- [Customer sign-in](https://car-washing-booking-system-client.vercel.app/customer/login)
- [Customer registration](https://car-washing-booking-system-client.vercel.app/customer/register)
- [Super Admin sign-in](https://car-washing-booking-system-client.vercel.app/super-admin/login)

Browser mein link kholkar apne account se sign in karein. Customer account registration page se banaya ja sakta hai. Worker aur company-admin accounts company ke authorized administrator se milte hain. Super Admin access sirf platform operator ke liye hai.

## 2. Roles at a glance

| Role | Main kaam |
|---|---|
| Super Admin | Companies, company administrators, platform plans, subscriptions, feature access, imports, platform reports, aur audit/security views manage karna |
| Company Admin | Apni company ke locations, customers, cars, services, memberships, workers, bookings, payments, support, aur reports manage karna |
| Customer | Apna profile, society/flat/car details, wash bookings, memberships, wallet, payment history, aur support requests manage karna |
| Worker | Assigned schedule dekhna, attendance punch karna, assigned wash complete karna, cash collection status record karna, aur leave/payroll details dekhna |

Company Admin ka access role permissions aur company ke enabled modules se control hota hai. Isliye har account ko ek jaise menu items dikhna zaroori nahi hai.

## 3. Admin panel: CRUD ka basic flow

Company Admin sign in karne ke baad left-side menu se module kholta hai.

1. **Create:** `Add ...` button select karein, required fields bharein, phir `Create`/`Save` karein.
2. **Read:** List/table mein record dekhein. Zaroorat par search, status filter, refresh, ya export use karein. Details kholne ke liye record par click/view action use karein.
3. **Update:** Record ke `Edit` action ko kholkar fields badlein, phir `Update`/`Save` karein. Status badalne se pehle uska operational effect check karein.
4. **Delete:** Delete action select karke confirmation dialog mein record verify karein aur tabhi confirm karein. Delete ke baad record ya uske linked workflows par asar ho sakta hai. Booking ko sirf list se hatane ke liye delete karne ke bajaye, normal customer request par booking cancel karein.

Form ke validation messages ko follow karein. Save ke baad success/error notification dekhein; error aaye to same action ko baar-baar submit karne ke bajaye details verify karein.

### Company Admin menu guide

| Menu | Kis kaam ke liye |
|---|---|
| Company | Company profile aur company details dekhna |
| Society, Flat, Car | Service locations aur vehicle records manage karna |
| WashServices, Plan & Charges, Membership Management, Offers | Services, pricing/plans, memberships aur eligible offers configure karna |
| Worker Management, Schedule Shift | Workers aur unki shifts manage karna |
| Booking, Booking Assignment | Wash bookings dekhna/manage karna aur workers assign karna |
| Attendance, Leave Requests, Payroll | Staff attendance, leave, aur payroll operations |
| Payment Reconciliation, Cash Collections | Payments aur offline cash collection records verify karna |
| Reports & Analytics, Inventory | Operations reports aur inventory records |
| Complaints & Support, Settings & Permissions | Customer support aur company-level access settings |

Admin ka menu account ke hisaab se chhota ho sakta hai. Koi item na dikhne par company administrator se role permission aur feature access confirm karein.

## 4. Recommended company setup

Naye company workspace ko configure karte waqt yeh order follow karein:

1. **Company details** verify karein.
2. **Society** add karein aur uske andar **Flat** records banayein.
3. **Wash services** aur unke prices/duration configure karein.
4. Zaroorat ke mutabik **plans, membership terms, aur offers** configure karein.
5. **Workers** banayein, society assignments aur work shifts set karein.
6. Customer accounts aur unke **society, flat, aur cars** ki details verify karein.
7. Test customer se booking karke booking, worker assignment, service completion, aur payment record ka flow verify karein.

Customer ke liye membership/booking options uske selected car ki society aur us car ki verification/active status par depend karte hain.

## 5. Customer: account se completed wash tak

### Account aur vehicle taiyar karein

1. Customer registration page par account banayein, phir sign in karein.
2. `My Profile` mein contact details check karein.
3. `My Society` aur `My Flat` mein sahi location details select/set karein.
4. `My Cars` mein car details add karein aur registration details sahi bharein.
5. Car verification complete hone ka intezar karein. Booking ke liye verified, active car zaroori hai.

### Wash booking banayein

1. `Book a Wash` kholein.
2. Verified car aur available active service select karein.
3. Individual payment ya eligible active membership choose karein.
4. Date/date range select karein, phir car ki availability batayein: `Any operating time`, `Flexible time window`, ya `Fixed start time`. Flexible window mein wash usi window ke andar complete hona chahiye. Fixed time worker na milne par automatically move nahi hoga.
5. Individual payment ke liye screen par diye gaye payment options mein se chun kar booking submit karein.
6. `My Bookings` mein booking status aur payment status check karein. Worker capacity kam hone par valid booking reject nahi hoti; team worker arrange karti hai. `Any operating time` ya flexible window mein available worker ke hisaab se time set ho sakta hai. Fixed time ko system khud nahi badlega.

Booking society service hours/closures, company plan limits, aur membership ki validity/wash balance se prabhavit ho sakti hai. Worker shift ya capacity issue aane par admin assignment screen mein staffing required booking dekhega. Multiple dates ke request mein har date ka result check karein. Time window tabhi accept hogi jab usmein selected service duration fit ho.

### Booking ko follow karein

- `My Bookings` se upcoming aur previous bookings dekhein.
- Allowed booking par `Reschedule` ya `Cancel` action use karein. Cancelled ya completed bookings ko aam taur par reschedule nahi kiya ja sakta.
- Agar team ko requested time ke bahar reschedule karna zaroori ho, `My Bookings` mein alternative date/time aur reason review karein. Aap accept karenge tabhi booking badlegi; decline karne par current schedule unchanged rahega. Offer proposed/original service time tak valid rehta hai.
- `Cleaning Status` se wash progress dekhein.
- Wash complete hone ke baad available ho to rating/review submit karein.
- Monthly booking reminder sirf reminder hai; yeh booking reserve nahi karta aur payment nahi leta.

## 6. Membership aur wallet

1. `My Cars` mein active aur verified car hona chahiye.
2. `My Memberships` kholkar car select karein. Us car ki society ke liye available plans hi dikhte hain.
3. Plan, listed offer (agar available ho), aur payment option select karke purchase submit karein.
4. Online payment complete karein. Offline payment choose ki ho to membership payment confirmation ke baad hi active hogi.
5. Membership status aur remaining washes `My Memberships` mein check karein.

`My Wallet` recharge/transaction options ke liye hai. Available payment methods company configuration aur screen par enabled options ke mutabik badal sakte hain.

## 7. Worker: shift aur wash completion

1. Worker account se sign in karke `My Schedule` mein assigned bookings dekhein.
2. Shift ke kaam ke liye `Attendance` mein location permission dein, camera se photo lein, aur `Verify location` ke baad punch karein. Punch-in/out assigned Society ke configured 400 ya 500 metre geofence ke andar hi allowed hai.
3. Booking ke car QR code ko scan karke sahi vehicle confirm karein.
4. Booking par `Start Work` karein; wash checklist aur required photos complete karein.
5. Zaroorat par work pause karke baad mein resume karein. Completion se pehle required checklist items aur after photo complete karein.
6. Cash payment ho to assigned workflow mein collection status sahi record karein.
7. `Attendance Report`, `Leave Requests`, `Cash Transactions`, aur `Payslips` se apne records dekhein.

Worker sirf assigned bookings aur apne account ke records manage karta hai; booking/vehicle/customer master records ke CRUD ke liye Company Admin se sampark karein.

## 8. Booking aur payment statuses

Booking ka service status aur payment status alag cheezein hain.

| Booking status | Matlab |
|---|---|
| Pending | Booking abhi confirm/complete nahi hui |
| Confirmed | Booking scheduled/confirmed hai |
| InProgress | Service chal rahi hai |
| Completed | Service complete ho gayi |
| Cancelled | Booking cancel ho chuki hai |

Payment status screen par `Pending`, `Paid`, `Failed`, ya `Refunded` ho sakta hai. Payment record ko sirf booking service status dekhkar paid na samjhein.

## 9. Common issues aur kya check karein

| Issue | Pehle yeh check karein |
|---|---|
| Sign in nahi ho raha | Sahi role ka sign-in page, email/credentials, aur account access verify karein; password reset link available ho to use karein |
| Menu option missing hai | Role permission, company feature access, aur company administrator se access confirm karein |
| Membership plans nahi dikh rahe | Verified active car select hai, society/flat details sahi hain, aur us society ke liye plan available/enabled hai |
| Booking submit nahi ho rahi | Car verification, future date/time, service availability, membership wash balance, payment selection, aur company booking limit check karein |
| Membership abhi active nahi | Online payment confirmation ya offline payment approval pending ho sakti hai; status refresh karke check karein |
| Worker attendance save nahi hui | Location permission on karein aur configured worksite ke paas se punch karein; error message ko admin ko bhejein |
| Wash complete nahi ho raha | Booking QR verify hua ho, required checklist aur after photo complete ho, aur required payment/collection workflow sahi ho |

Support ko issue bhejte waqt role, screen/menu ka naam, booking/customer reference, issue ka waqt, aur poora error message share karein. Password, OTP, payment card details, ya secret links kabhi share na karein.

## 10. Client handover checklist

- Har role ke liye test login aur sahi sign-in link.
- Company ka naam, enabled features, aur role permissions.
- Society, flat, services/prices, plans, workers, aur shifts ka initial setup.
- Ek end-to-end test: customer registration → car verification → booking → worker assignment → wash completion → payment reconciliation.
- Customer support contact aur escalation process.
- Client ke production domain aur enabled payment methods ki confirmation.

Yeh guide user-facing web workflows ko cover karti hai. Deployment credentials, provider configuration, aur backend maintenance ke liye project administrator ki alag operational handover zaroori hai.
