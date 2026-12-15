---
name: analyze-before-change
description: Analyze a requested change without editing files.
---

Do not modify any files.

Analyze the requested change in this repository:
1. Find the relevant implementation and all important callers.
2. Explain the current end-to-end behavior.
3. Identify API, database, navigation, state, platform, and backward-compatibility dependencies.
4. Identify likely regression risks.
5. Propose the smallest safe implementation.
6. List exact files that would need changes and tests to run.

Do not implement until I explicitly approve the plan.
