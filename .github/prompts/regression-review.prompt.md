---
name: regression-review
description: Review current changes for regressions without modifying files.
---

Do not edit files.

Review the current diff as a regression-focused reviewer:
- Identify unintended behavior changes and unrelated edits.
- Check API request/response contracts, auth, permissions, and error handling.
- Check database compatibility and data-loss risks.
- Check React Native Android/iOS behavior, navigation, state, and file handling where relevant.
- Check missing tests and edge cases.
- Report findings by severity with file and line references.
- If no issues are found, state what was reviewed and what could not be verified.
