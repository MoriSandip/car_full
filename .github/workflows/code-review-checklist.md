# Code Review Checklist

Use this checklist before merging or releasing any code change.

## 1. Scope and intent
- [ ] The change matches the approved requirement.
- [ ] The implementation is limited to the required scope.
- [ ] Unrelated refactoring or formatting changes were avoided.
- [ ] Any additional issue discovered was reported separately, not silently changed.

## 2. Existing behavior and compatibility
- [ ] Existing business rules, conditions, validations and callbacks are preserved.
- [ ] Public function signatures, component props and exported names remain compatible.
- [ ] API routes, HTTP methods, request payloads and response shapes remain compatible.
- [ ] Existing navigation and state-management behavior remains compatible.
- [ ] Platform-specific behavior (Android/iOS) has been considered where relevant.

## 3. Change impact
- [ ] All usages of modified shared components, hooks, utilities and services were searched.
- [ ] Dependent screens, modules, API consumers and database objects were identified.
- [ ] Database schema or data changes are documented and safely reversible where possible.
- [ ] New dependencies are necessary, approved and compatible with the project.

## 4. Code quality
- [ ] Code follows the repository's existing conventions and architecture.
- [ ] No duplicated logic was introduced unnecessarily.
- [ ] Errors are handled consistently.
- [ ] Loading, empty, success and failure states are handled where applicable.
- [ ] No debug statements, temporary code or dead code remain.
- [ ] No secrets, tokens, private keys or personal data are logged or committed.

## 5. Security and data safety
- [ ] Inputs are validated at the appropriate trust boundary.
- [ ] Authorization is enforced on the server, not only in the UI.
- [ ] Database queries use safe parameterization or the ORM's safe query APIs.
- [ ] File uploads validate size, type and access permissions.
- [ ] Sensitive values are stored in approved secret/environment mechanisms.
- [ ] Destructive operations have explicit safeguards and approval.

## 6. Tests and verification
- [ ] Relevant unit tests were run.
- [ ] Relevant integration/API tests were run.
- [ ] Regression tests for affected existing behavior were run.
- [ ] Lint and type checks were run when available.
- [ ] Build or platform checks were run when relevant.
- [ ] Tests not run, and the reason, are explicitly reported.

## 7. Final review report

Record:
- Summary of the change:
- Files changed:
- Important functions/components changed:
- Tests executed and results:
- Tests not executed:
- Compatibility considerations:
- Known risks or follow-up work:

## Review decision

- [ ] Approve
- [ ] Request changes
- [ ] Block: critical issue

**Rule:** A successful build is not proof that existing functionality has not regressed. Review the diff and test affected behavior before approval.
