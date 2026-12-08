# Run the local frontend and backend through ngrok

Use ngrok only with a development database and test credentials. The frontend
runs on port `5173`, the Express API on port `3000`, and Vite proxies `/api`
and `/uploads` to the local API by default. **One frontend tunnel is enough**
for normal browser testing.

## Recommended: one tunnel for the frontend and API

1. Start a tunnel and keep that terminal open:

   ```powershell
   ngrok http 5173
   ```

   Copy the HTTPS forwarding URL, for example
   `https://example.ngrok-free.app`. Ngrok may show the service as offline until
   Vite starts.

2. Set `NGROK_HOST` in `car_wash_client/.env.local` to the hostname only,
   without `https://`:

   ```dotenv
   NGROK_HOST=example.ngrok-free.app
   ```

   If the file does not exist, create it from the example:

   ```powershell
   if (-not (Test-Path .\car_wash_client\.env.local)) {
     Copy-Item .\car_wash_client\.env.example .\car_wash_client\.env.local
   }
   ```

   Vite allows this exact host; it does not allow every ngrok hostname. The
   Vite proxy target defaults to `http://127.0.0.1:3000`.

3. In `Car-Wash-Booking-System-server/.env`, use a development database and
   unique local secrets, then set:

   ```powershell
   if (-not (Test-Path .\Car-Wash-Booking-System-server\.env)) {
     Copy-Item .\Car-Wash-Booking-System-server\.env.example .\Car-Wash-Booking-System-server\.env
   }
   ```

   Do not overwrite an existing `.env`; edit its values locally. Set:

   ```dotenv
   CORS_ALLOWED_ORIGINS=http://localhost:5173,https://example.ngrok-free.app
   APP_BASE_URL=https://example.ngrok-free.app
   API_PUBLIC_URL=http://127.0.0.1:3000
   NGROK_PUBLIC_ORIGIN=https://example.ngrok-free.app
   ```

   The frontend origin is used for payment return links and generated image
   links. Image requests then pass through Vite's `/uploads` proxy.

4. Start the backend in one terminal:

   ```powershell
   Set-Location .\Car-Wash-Booking-System-server
   npm run start:dev
   ```

5. Start Vite in another terminal:

   ```powershell
   Set-Location .\car_wash_client
   npm run dev -- --host 127.0.0.1 --port 5173
   ```

   Vite enforces port `5173`. Open/share the ngrok HTTPS URL. Browser API calls
   use `/api/v1` on that same origin and are proxied to the local backend.

If the ngrok hostname changes, update `NGROK_HOST` and the backend origin
settings, then restart Vite and the backend. The Vite host allowlist is exact
to avoid allowing arbitrary public hosts.

## Optional: use a separate public API tunnel

Use two tunnels only when a client must call Express directly. Start another
terminal with:

```powershell
ngrok http 3000
```

Set the client `.env.local` value to the API tunnel URL, including `/api/v1`:

```dotenv
VITE_API_BASE_URL=https://api-example.ngrok-free.app/api/v1
```

The web client adds ngrok's browser-warning bypass header to API requests and
image uploads when this direct API URL is configured.

Keep the frontend tunnel and set the backend `.env` values as follows:

```dotenv
CORS_ALLOWED_ORIGINS=http://localhost:5173,https://example.ngrok-free.app
APP_BASE_URL=https://example.ngrok-free.app
API_PUBLIC_URL=https://api-example.ngrok-free.app
NGROK_PUBLIC_ORIGIN=https://api-example.ngrok-free.app
```

Restart Vite and the backend after changing their environment files. For the
Android app, set `apiOrigin` in `cws/app.json` to the **frontend tunnel** in
one-tunnel mode or the **API tunnel** in separate-API mode. Rebuild/reinstall
the APK after changing `apiOrigin`.

## Safety checklist

- Ngrok links are public; share them only with intended testers.
- Never expose a production database or real customer/payment credentials.
- Never put database, JWT or payment secrets in frontend/mobile environment
  files.
- Stop each tunnel with `Ctrl+C` when testing ends.
- Use the backend's normal sign-in and role-based permissions.
