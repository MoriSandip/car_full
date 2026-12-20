Task: 
Worker is not available for this booking. Check approved leave and overlapping bookings. --- ye error aata hai.... 


task :
Worker is not available for this booking. Check approved leave and overlapping bookings.

agr leave approved hai/overlapping bookings. hai to us days ka ek list collect kro.... or usi page me bottom me pending task assigend kr ke list create kro taki ... admin wo peding days me kisi or worker ko task assigned kr skega... jis se bulk assigned break nhi hoga

task :
worker ne pause ka request bheja ... fir us din wo us task pr worked nhi kr skta... jab tak admin us ko same task dubaara reassigend na kre

Task: 
Worker or admin side "Pasue task" ka list report hoga

Task :
Worker side
Task done ho gya hai... to fir "Progress" tab me
"prepare" / "Wrok" tabbed nhi chaiye... direct "timeline" ka data hi "Progrees" me show ho... if task already done... otherwise jo "prepare" / "Work" or "timeline" tabbed hai wo wesa hi aayega

Task:
--Job details & Progress 
--Assignments Details
-- Booking details & work timeline

 - ye sabhi bottomsheet modal ka height fixed kr dena hai...

Task
Varify location me agr kuch error aata hai to wo error - cutom error bottomsheet modal me show kro

Task :
Jab bhi tab or screen me se navigate ho tab ... states ki value clear ho jani chhahiye

Task :
Disabled button or action button icon - gray color me chahiye

Task
Leave request's list me issue hai...

Task
Apply leave me date picker chahiye.. abhi date ke liye input hai,

Task:
Notificaiton ke tapped pr ... jo bhi data hai.. us perticullar screen me redirect krna hai... agr navigation required lagta hai to..

Task.
Customer ne worker ki service pr jo feedback or ratting diya wo worker bhi dekh skta hai..

Task:
My attendace : worker side two tab diye hai , wo muje nhi chhiye.. dono ko main screen me hi chahiye....

Task:
Mobile me.. customer side "Society management" ka title rename kr ke "Cars" kr do... or jo submenu aa rhe hai wo bhi removed kr do... main screen me "Society" / "Flat" / "Cars" tabbed direct load hoge

Task: 
"Use my current location" button ko icon action button me replaced kro

Task
Payment ka inovoice pdf download kr skta hai.. 

Task:
customer hai wo app se membership booked hi nhi kr skta.. fixed krna hai...

Task :
customer jab membership/booking krta hai tab 1 month select kiya date range se to abhi single single day ke liye single single time api called ho rha hai... api single time date range start/end date lekr ek hi baar called hona chahiye....

Task:
Date range start/end date jis jis page or flow me hai or same single sinlge time api called ho rha hai to usko sabhi page me fixed kro...

Task


This is a new [**React Native**](https://reactnative.dev) project, bootstrapped using [`@react-native-community/cli`](https://github.com/react-native-community/cli).

# Car wash mobile app

The app uses Redux Toolkit and RTK Query for API requests and keeps the signed-in
role/token in AsyncStorage.

## API connection

Start the Car Wash backend on port `3000` before opening the app. The API base
URL is configured in `app/config/api.ts`:

- Android emulator: `http://10.0.2.2:3000/api/v1`
- iOS simulator: `http://localhost:3000/api/v1`
- Development builds currently use
  the HTTPS ngrok URL configured as `apiOrigin` in `app.json`. For same-Wi-Fi
  testing, this can instead be the computer's private LAN API address. Android
  release builds require HTTPS.
- HTTP sends login credentials and tokens without transport encryption. Use
  this endpoint only on a trusted local network for development testing; use
  HTTPS before testing on an untrusted network or creating a release.

The mobile app calls the origin configured in `app.json`. For same-Wi-Fi
testing this can point directly at the backend's LAN address; for remote
testing it can point at the HTTPS ngrok URL, which proxies `/api` to port
`3000`. Do not set a phone's API origin to `localhost`: on a phone,
`localhost` refers to the phone itself.

## Remote client testing with ngrok

The web app uses Vite's `/api` proxy to reach the local backend. For a simple
shared test URL, tunnel the Vite port and point the mobile app at that same
HTTPS URL:

1. Start the backend from `Car-Wash-Booking-System-server` with
   `npm run start:dev`. In the backend `.env`, set
   `CORS_ALLOWED_ORIGINS` to include the exact HTTPS ngrok web origin and set
   `APP_BASE_URL`, `API_PUBLIC_URL`, and `NGROK_PUBLIC_ORIGIN` to that origin
   so payment callbacks and uploaded-image links use the tunnel.
2. In `car_wash_client`, copy `.env.example` to `.env.local` if needed and set
   `NGROK_HOST` to the tunnel hostname only (no protocol). Start Vite with
   `npm run dev -- --host 127.0.0.1 --port 5173`.
3. In another terminal run `ngrok http 5173`. Open its HTTPS forwarding URL in
   a browser. The configured host allow-list includes the current test domain;
   update `NGROK_HOST` and restart Vite if ngrok assigns a different hostname.
4. Set `apiOrigin` in `app.json` to that same HTTPS origin, rebuild the Android
   APK, and reinstall it. The mobile app sends API requests through Vite's
   `/api` proxy, which forwards them to the local backend.

Vite proxies `/api` and `/uploads` to the backend. The backend still needs the
exact ngrok web origin in `CORS_ALLOWED_ORIGINS`, because the browser's Origin
header is forwarded to Express. If you expose port `3000` directly through a
separate API tunnel instead, set mobile `apiOrigin` and backend `API_PUBLIC_URL`
to that API tunnel origin and configure the web origin in the backend CORS list.

Ngrok URLs are public to anyone who has the link. Use a development database
and test accounts only, do not expose production credentials/data, and stop
the ngrok process when testing is finished.

## Role flows

- **Customer:** register/sign in; dashboard; society registration and
  verification tracking; flat registration/update/removal; car
  registration/update/removal; month calendar and slot booking; booking
  history, online payment and rescheduling; membership plan/offer discovery,
  purchase and payment; and editable profile/sign out.
- **Worker:** sign in with an administrator-created worker account; dashboard;
  monthly schedule with date-grouped jobs, assigned-job search/status filters;
  start, pause, resume, and complete actions; and profile/sign out.
- Both roles can view their profile and sign out. An expired access token takes
  the app back to sign in.

These screens call the existing backend through Redux Toolkit Query. Requests
include the current bearer token automatically. Customer and worker profiles
can be updated through authenticated `PATCH /customers/me` and
`PATCH /workers/me` requests; status, salary, and credentials remain
administrator-managed. The mobile endpoints cover `/customers/login`,
`/customers/register`, `/customers/me`, `/societies/my`,
`/flats/my`, `/cars/my`, `/wash-services`, `/bookings/availability`,
`/bookings`, and `/bookings/batch` for date-range booking submission. Worker endpoints
include `/workers/login`, `/workers/me`, `/workers/dashboard`, and
`/workers/assigned-bookings` (including work actions).

Customers need a verified society before registering a flat, a verified flat
before registering a car, and an active verified car before submitting a
booking. Customer booking times are generated from the society's configured
operating hours; a worker or pre-created slot is not required to accept the
booking. Worker assignment can happen later. Customer verification and any
server-side validation errors are shown in the app.

Membership checkout uses the server's Stripe configuration and returns to the
customer web app. After returning to the mobile app, refresh My Memberships or
My Bookings to load the webhook-confirmed payment status.

## Node.js version for Android builds

React Native `0.87.1` requires a supported Node.js version. This project pins
`22.13.0` in `.nvmrc`; use it in the same terminal that runs the Android build:

```sh
cd cws
nvm install
nvm use
node --version
npm ci
npm run build-android
```

The Android build scripts check for `Array.prototype.toReversed` before starting
Gradle. The Metro error `configs.toReversed is not a function` means Gradle is
using an older Node.js runtime. If you build from Android Studio, make sure its
Gradle process can find a React Native-supported Node.js version as well.

# Getting Started

> **Note**: Make sure you have completed the [Set Up Your Environment](https://reactnative.dev/docs/set-up-your-environment) guide before proceeding.

## Step 1: Start Metro

First, you will need to run **Metro**, the JavaScript build tool for React Native.

To start the Metro dev server, run the following command from the root of your React Native project:

```sh
# Using npm
npm start

# OR using Yarn
yarn start
```

## Step 2: Build and run your app

With Metro running, open a new terminal window/pane from the root of your React Native project, and use one of the following commands to build and run your Android or iOS app:

### Android

```sh
# Using npm
npm run android

# OR using Yarn
yarn android
```

### iOS

For iOS, remember to install CocoaPods dependencies (this only needs to be run on first clone or after updating native deps).

The first time you create a new project, run the Ruby bundler to install CocoaPods itself:

```sh
bundle install
```

Then, and every time you update your native dependencies, run:

```sh
bundle exec pod install
```

For more information, please visit [CocoaPods Getting Started guide](https://guides.cocoapods.org/using/getting-started.html).

```sh
# Using npm
npm run ios

# OR using Yarn
yarn ios
```

If everything is set up correctly, you should see your new app running in the Android Emulator, iOS Simulator, or your connected device.

This is one way to run your app — you can also build it directly from Android Studio or Xcode.

## Step 3: Modify your app

Now that you have successfully run the app, let's make changes!

Open `App.tsx` in your text editor of choice and make some changes. When you save, your app will automatically update and reflect these changes — this is powered by [Fast Refresh](https://reactnative.dev/docs/fast-refresh).

When you want to forcefully reload, for example to reset the state of your app, you can perform a full reload:

- **Android**: Press the <kbd>R</kbd> key twice or select **"Reload"** from the **Dev Menu**, accessed via <kbd>Ctrl</kbd> + <kbd>M</kbd> (Windows/Linux) or <kbd>Cmd ⌘</kbd> + <kbd>M</kbd> (macOS).
- **iOS**: Press <kbd>R</kbd> in iOS Simulator.

## Congratulations! :tada:

You've successfully run and modified your React Native App. :partying_face:

### Now what?

- If you want to add this new React Native code to an existing application, check out the [Integration guide](https://reactnative.dev/docs/integration-with-existing-apps).
- If you're curious to learn more about React Native, check out the [docs](https://reactnative.dev/docs/getting-started).

# Troubleshooting

If you're having issues getting the above steps to work, see the [Troubleshooting](https://reactnative.dev/docs/troubleshooting) page.

# Learn More

To learn more about React Native, take a look at the following resources:

- [React Native Website](https://reactnative.dev) - learn more about React Native.
- [Getting Started](https://reactnative.dev/docs/environment-setup) - an **overview** of React Native and how setup your environment.
- [Learn the Basics](https://reactnative.dev/docs/getting-started) - a **guided tour** of the React Native **basics**.
- [Blog](https://reactnative.dev/blog) - read the latest official React Native **Blog** posts.
- [`@facebook/react-native`](https://github.com/facebook/react-native) - the Open Source; GitHub **repository** for React Native.


i dont want to hacked my system so please check below points
- Hide all api keys - check .env file and setup
- protect my admin route
- add custom 404 page not found - worng route
- unique title for every page
- a meta description on every page
-Internal links between pages
-Sitemap, submitted in search console
-robots.txt checked
-share preview image
-Alt text on every image
-spam protection on forms
-seneitze all form xss
-TEST api with - 100000 users
-Check for sql injection
-Block cross site scripting
-Add CSRF protection
-Validate file uploads - max size 5 MB
-Fix broken object-level authorization
-Add rate limiting
-All form validation - check all input validate
-Secure JWT secretes + access token + refresh token
-Turn off debug mode
-Kepp API secretes server-side
-Hash passwords securely
-Add multi-factor authentication - two type - email / phone number - otp sent and verify - SKIP
-Tighten CORS settings - SKIP
-Remove auth tokens from local storage
-Enforce  permissions server-side
-Enable Row-level security
-Verify webhooks signatures
-Check fir SSRF
-Remove exposed source maps
-Change default credentials
-Keep sensitive data out of logs
-Update vulnerabke dependancies - SKIP

-- check users access
-- add sequrity headers
-- removed unyused packaged
-- check exposed files
-- secure database
-- caching
-- load balancing
-- server proxies
-- API gate wayes
-- CI/cd - skip
-- Docker -- skip
-- api timeouts - recalled api
-- Event driven architecture
-- distributed transaction
-- dead letter queues
-- Websockets
-- long pollings
-- server sent evnets
-- database indexing
-- query optimizations
-- N+1 query
-- connection pooling
-- Read replicas
--  Deadlock
-- Garbaged collection
-- Thread safty
-- Autoscalling
-- Horizontal and vertical sacalling
-- CDN
-- Edge caching
-- cache invalidation
-- matrics
-- Alterts
-- Error bugets
-- JWt rotations
Encriotion at rest
encription in transit
-- 

22.13.0