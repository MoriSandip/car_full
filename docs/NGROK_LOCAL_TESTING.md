# Local client testing with ngrok

Use this setup to let customers test the local web app and Android app from
another Wi-Fi/network. It exposes a **development** web server through ngrok;
do not use a production database or real customer/payment credentials.

## One public URL for web and mobile

The Vite development server proxies `/api` requests to the local Express API,
so both clients can use one ngrok tunnel to port `5173`.

### 1. Start the backend

Copy `Car-Wash-Booking-System-server/.env.example` to `.env`, configure a
development database and unique local secrets, set `CORS_ALLOWED_ORIGINS` to
include `https://stingily-varying-bloomers.ngrok-free.dev`, and set
`APP_BASE_URL`, `API_PUBLIC_URL`, and `NGROK_PUBLIC_ORIGIN` to that HTTPS
origin. Then run:

```sh
cd Car-Wash-Booking-System-server
npm run start:dev
```

The API listens on port `3000`, which is the target of the Vite `/api` proxy.

### 2. Start the web app with the tunnel host allowed

In `car_wash_client`, copy `.env.example` to `.env.local` and set `NGROK_HOST`
to the hostname shown by ngrok, without `https://`:

```dotenv
NGROK_HOST=stingily-varying-bloomers.ngrok-free.dev
```

Start Vite:

```sh
cd car_wash_client
npm run dev -- --host 127.0.0.1 --port 5173
```

`vite.config.ts` allows this exact host (not every ngrok hostname). If ngrok
assigns a new hostname, update `NGROK_HOST`, the backend CORS/public-origin
values, and mobile `apiOrigin`, then restart the affected services.

### 3. Start ngrok and share the HTTPS URL

In another terminal:

```sh
ngrok http 5173
```

Share the HTTPS forwarding URL with the client. If ngrok displays its browser
warning page, the client can use the page's **Visit Site** action to continue.
The app's `/api/v1` and `/uploads` calls are proxied by Vite to the local backend.

### 4. Point the Android app to the same tunnel

Set `apiOrigin` in `cws/app.json` to the HTTPS web tunnel origin, with no path:

```json
{
  "name": "CwApp",
  "displayName": "CwApp",
  "apiOrigin": "https://stingily-varying-bloomers.ngrok-free.dev"
}
```

If the hostname changes, update both `cws/app.json` and
`car_wash_client/.env.local`, then restart Vite and rebuild/reinstall the APK.
With the tunnel still running, build from the `cws` directory:

```sh
nvm install
nvm use
npm run build-android
```

The release app uses HTTPS and sends the `ngrok-skip-browser-warning` header
for API requests. The APK is written to
`cws/android/app/build/outputs/apk/release/app-release.apk`.

## Optional: expose the API on a separate tunnel

Only use this if a client needs to call the Express API directly rather than
through Vite's proxy:

```sh
ngrok http 3000
```

Set the mobile `apiOrigin`, `API_PUBLIC_URL`, and `NGROK_PUBLIC_ORIGIN` to this
API tunnel URL. If a browser calls that API origin directly, add the exact web
origin to the comma-separated `CORS_ALLOWED_ORIGINS` value in the backend
`.env`, then restart the backend. Keep the API tunnel temporary and use test
credentials/data only.

## Safety checklist

- Ngrok links are public; share them only with intended testers.
- Keep the tunnel on a development database and non-production credentials.
- Never put database/JWT/payment secrets in the web or mobile client.
- Stop the ngrok process with `Ctrl+C` when the test ends.
- Use the backend's normal sign-in and role-based permissions; do not share
  administrator credentials with testers who do not need them.
