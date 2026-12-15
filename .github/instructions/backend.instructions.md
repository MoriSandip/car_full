---
applyTo: "backend/**/*,server/**/*,api/**/*,src/controllers/**/*,src/routes/**/*,src/services/**/*"
---

# Backend-specific instructions

- Trace route → middleware → controller → service → database before editing.
- Preserve endpoint URLs, methods, auth middleware, status codes, and JSON response structure.
- Keep business logic out of route declarations where the existing architecture separates it.
- Validate and normalize request data; reject invalid input with the project's established error format.
- Enforce authorization on the server. Never rely on frontend-only role checks.
- Derive user/tenant ownership from trusted authentication context, not arbitrary request body fields.
- Use parameterized queries or the project's safe ORM patterns.
- Use transactions for related writes that must succeed or fail together.
- Avoid logging credentials, tokens, personal data, or full sensitive payloads.
- Keep error handling consistent with existing middleware.
- Add/update tests for success, validation failure, unauthorized access, and not-found cases.
- Do not change database schema, environment variables, or dependencies without approval.
