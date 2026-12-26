# System automation

This folder contains Playwright automation for web routes, role guards, page smoke checks and field inventories.

## 1. Configure

Copy `.env.example` to `.env`, set the web URL and test credentials for the roles you can access.

```powershell
Copy-Item .env.example .env
npm install
npm run install:browsers
npm test
```

Do not commit `.env` or real credentials.

## 2. Execute by role

```powershell
npm run test:admin
npm run test:customer
npm run test:worker
npm run test:superadmin
```

The default Playwright webServer starts the Vite client. Set `E2E_SKIP_WEBSERVER=true` to test an already-running client.

## 3. Output

- `report/`: HTML Playwright report
- `test-results/`: screenshots, traces and videos for failures
- Field inventory JSON: attached to every successful page test

## 4. Scope

The suite starts with route/page smoke coverage and field discovery. Mutating CRUD, payment, refund and support-cascade tests require dedicated test accounts and disposable test data. Those scenarios must use separate test tenants and never run against production.

## 5. Coverage behavior

For each role/page:

- Logs in with the role's environment credentials.
- Opens every route in the matrix.
- Inventories visible inputs, textareas, selects and buttons.
- Attempts the first submit action on a visible form to validate browser-required fields.
- Captures console errors, screenshots and traces for failures.
- Produces HTML report and per-test field/validation artifacts.

## 6. Mutation suites

The mutation suites are guarded and disabled by default. They cover Admin, Customer, Worker and Super Admin workflows, but require a disposable environment and test credentials.

```powershell
Copy-Item .env.example .env
# Set E2E_MUTATIONS_ALLOWED=true
# Set E2E_TEST_RUN_ID to a unique disposable run
npm run test:safety
npm run test:mutations
```

`mutation-safety.spec.ts` verifies that production hosts and the default disabled state are rejected. No mutation suite may run against a host outside `E2E_MUTATION_HOST_ALLOWLIST`.
