---
applyTo: "**/*.{test,spec}.{js,jsx,ts,tsx},**/__tests__/**/*,**/tests/**/*"
---

# Testing instructions

- Test observable behavior, not private implementation details.
- Add regression coverage for the reported bug before or alongside the fix where feasible.
- Include normal, boundary, invalid-input, loading, empty, and error cases as appropriate.
- Preserve existing test conventions and fixtures.
- Do not weaken, delete, skip, or rewrite a failing test merely to make the suite pass.
- Use deterministic tests; avoid real network calls unless the test is explicitly an integration test.
- Mock external services at the boundary and assert relevant calls/payloads.
- Run the targeted test first, then the relevant suite.
- Report tests that could not be run and why.
