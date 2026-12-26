
---
mode: ask
description: Analyze a requested code change without modifying files.
---

Analyze the following requirement:

${input:requirement:Describe the requested change}

IMPORTANT:
- Read existing implementation first.
- Do not modify any files.
- Identify all dependencies.
- Identify shared components.
- Identify possible side effects.
- Find existing tests.
- Suggest the smallest safe implementation.

Return:
1. Current behavior.
2. Required behavior.
3. Files affected.
4. Functions affected.
5. Regression risks.
6. Test plan.

Wait for my approval.
