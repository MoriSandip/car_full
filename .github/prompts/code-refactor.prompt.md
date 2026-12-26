---
mode: ask
description: Plan a safe, minimal refactor while preserving existing behavior.
---

# Safe Code Refactor

Refactor request:
${input:refactor_request:Describe what should be refactored and why}

## Mandatory rules
- Start in analysis-only mode. Do not edit files in this run.
- Read the target implementation and its relevant callers, tests and dependencies.
- Describe the current behavior before proposing a refactor.
- Preserve business logic, validation, side effects, API contracts, component props,
  exported names and platform behavior unless the user explicitly approves a change.
- Prefer the smallest behavior-preserving refactor.
- Do not combine feature work, bug fixes, dependency upgrades or unrelated formatting.
- Do not add packages unless explicitly approved.
- Do not claim behavior is preserved without evidence from tests or code analysis.

## Analysis output
1. Refactor goal and expected benefit.
2. Current behavior and important invariants.
3. Files and symbols likely to change.
4. Callers/dependencies found.
5. Regression risks and compatibility concerns.
6. Tests that should protect current behavior.
7. A small, ordered implementation plan.
8. Any assumptions or questions requiring clarification.

Stop and wait for approval before editing.

## After approval
Implement only the approved plan. Keep the diff focused. Do not silently expand scope.

## Verification
- Inspect the final diff for unrelated changes.
- Run the most relevant existing tests, lint and type checks available.
- Add or update tests only when approved or clearly required by the task.
- Report exact commands run and their actual outcomes.
- Clearly list untested behavior and remaining risks.

## Final report
- Files changed:
- Behavior intentionally preserved:
- Refactor performed:
- Tests executed and results:
- Tests not executed:
- Remaining risks:
