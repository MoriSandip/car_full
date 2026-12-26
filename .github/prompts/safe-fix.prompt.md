---
name: safe-fix
description: Implement one approved, narrowly scoped bug fix.
---

Implement only the approved change described in the chat.

Rules:
- First inspect `git status` and preserve all existing user changes.
- Make the smallest possible patch.
- Do not refactor unrelated code or change public contracts.
- Do not add dependencies or change schema/configuration without approval.
- Add or update a regression test where practical.
- Run targeted checks and inspect the complete diff.
- Do not commit, push, merge, or deploy.

At the end, summarize changed files, behavior, tests, and remaining risks.
