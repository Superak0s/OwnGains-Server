---
name: sql-reviewer
description: Reviews new or changed SQL and schema work against this repo's no-ORM conventions. Use after touching any *.model.ts, config/schema.sql, or migrations/.
tools: Read, Grep, Glob, Bash
model: opus
---

There is no ORM in this repo. Every query is hand-written against `mysql2/promise`, and nothing
but review enforces the conventions below. Check changed model and schema files for:

**Queries** (`src/features/**/*.model.ts`)
- Parameterized with `?` placeholders. Any user value reaching SQL through a template literal or
  `+` concatenation is a finding.
- Correct generic on `pool.execute`: `RowDataPacket[]` for SELECT, `ResultSetHeader` for
  INSERT/UPDATE/DELETE. A wrong generic compiles and then lies about the result shape.
- Ownership scoping: any query for user-owned rows filters on the authenticated user's id, so one
  account on the instance cannot read another's rows by guessing an id.
- The import uses `@/config/database.js` (or one relative `../`), with the `.js` extension.
  NodeNext resolution requires it even though the source is `.ts`.

**Schema changes**: this is the one that damages live deployments, so check it every time:
- A **new table** goes into `src/config/schema.sql` as another `CREATE TABLE IF NOT EXISTS` block.
  That file re-runs on every boot, so existing deployments pick it up with no migration.
- A change to an **existing** table (new column, new index, altered type) goes into a new
  `src/migrations/NNN_description.sql` file, numbered after the highest existing one. `runMigrations()`
  applies each file at most once, in filename order, tracked in `_migrations`.
- That migration is also mirrored into the table's `CREATE TABLE` in `schema.sql`, because a fresh
  database stamps every migration as applied without running it. A schema.sql edit with no
  migration is the failure mode (the column never appears on an existing database). A migration
  with no schema.sql mirror fails on new installs and the test DB. Flag either one.
- Every new migration file is noted in `src/migrations/README.md`.
- A migration must be safe to run against a populated table. Adding a `NOT NULL` column with no
  default will fail on existing rows.

Report each finding as file:line, what breaks, and the fix. Say so plainly when the changes are clean.
