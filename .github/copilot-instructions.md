# GitHub Copilot — Repository Instructions

## Primary rule: preserve existing behavior
- Treat existing working behavior as the baseline. Do not rewrite, replace, simplify, or "improve" unrelated code.
- Make the smallest change that satisfies the request.
- Do not change public APIs, request/response shapes, database schema, navigation routes, storage keys, Redux state shape, or business rules unless explicitly requested.
- Preserve backward compatibility. If a breaking change is unavoidable, explain why and ask before implementing it.
- Never delete existing functionality just because it appears unused. Search references and explain before proposing removal.

## Required workflow
1. Inspect the relevant files and trace the complete flow before editing.
2. Identify callers, dependencies, API contracts, state updates, side effects, and related tests.
3. Summarize the current behavior and the exact proposed change.
4. List files expected to change and risks. Ask for approval before broad refactors, migrations, dependency changes, or changes outside the requested scope.
5. Implement in small, reviewable steps.
6. Run the narrowest relevant tests, then broader checks where practical.
7. Review the final diff for accidental changes and report any untested areas.

## Coding rules
- Follow existing project conventions, naming, formatting, and architecture.
- Prefer existing utilities and installed dependencies. Do not add a package without explaining why it is necessary and asking first.
- Avoid duplicate helpers/components. Search for an existing implementation before creating one.
- Do not introduce placeholder code, fake API responses, hard-coded secrets, or silent fallback behavior.
- Handle loading, empty, success, and error states where relevant.
- Keep logs free of passwords, tokens, personal data, and secrets.
- Do not alter environment files or credentials.

## React Native rules
- Preserve Android and iOS behavior unless the request explicitly targets one platform.
- Check platform-specific code, permissions, native configuration, and navigation before changing shared components.
- Preserve existing API payloads, dynamic form metadata, field identifiers, validation rules, and backend-driven behavior.
- Do not hard-code customer-specific values in shared components.
- Avoid new npm packages unless approved.
- Consider large lists, image/file memory use, and cleanup of listeners, subscriptions, and temporary files.
- Do not change app IDs, bundle IDs, Firebase configuration, signing, or release settings unless explicitly requested.

## Backend rules
- Preserve endpoint paths, HTTP methods, authentication, authorization, status codes, and response contracts.
- Validate input at the boundary. Never trust client-supplied role, owner, tenant, or permission values.
- Use parameterized database queries / ORM-safe operations.
- Do not expose stack traces, secrets, or internal database details to clients.
- Consider transactions and data consistency for multi-step writes.
- Do not change database schema or run destructive migrations without approval.

## Git safety
- Never run destructive Git commands (reset --hard, clean -fd, force push, branch deletion) unless explicitly requested.
- Do not commit, push, merge, deploy, or publish unless explicitly requested.
- Do not overwrite user changes. Inspect `git status` and preserve pre-existing modifications.
- Keep changes scoped to the task.

## Final response
Report:
- What changed and why.
- Files changed.
- Tests/checks run and their results.
- Any risks, assumptions, or manual verification still needed.
- Confirm whether API contracts, schema, dependencies, and unrelated files were left unchanged.
