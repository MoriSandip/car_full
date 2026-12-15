---
applyTo: "**/*.{sql,prisma,drizzle,entity,model,migration}*,**/migrations/**/*,**/schema/**/*"
---

# Database instructions

- Treat existing production data and schema compatibility as critical.
- Inspect current schema, indexes, constraints, views, stored procedures, and callers before proposing changes.
- Never drop, truncate, rename, or bulk-overwrite production data without explicit approval.
- Prefer additive, backward-compatible migrations.
- For migrations, document forward and rollback considerations.
- Preserve existing column names, types, nullability, defaults, keys, and relationships unless requested.
- Consider indexes and query plans for frequently filtered/joined columns.
- Use transactions where supported for multi-step changes.
- Parameterize values; never concatenate untrusted input into SQL.
- Update related views, stored procedures, API mappings, and tests when a schema change is approved.
- Do not execute migrations against a live environment.
