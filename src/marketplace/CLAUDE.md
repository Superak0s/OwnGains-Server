# Skin marketplace

A second entry point (`server.ts`, `cli.ts`) with its own image (`Dockerfile.marketplace`), compose profile and schema (`schema.sql`, `skin*` tables in the server's database, re-run on every boot, no migrations yet). It shares `config/database.ts`, `errorHandler` and validation helpers with the server but no routes or tables. Auth is the caller's bearer token checked against `AUTH_SERVER_URL/api/auth/me` (`auth.ts`). Tests run against the same test database, and `global-setup.ts` creates its tables.
