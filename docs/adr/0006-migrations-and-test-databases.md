# ADR 0006: Our own script changes the tables, and unit tests run on a real Postgres

Status: accepted (DN-16, 2026-12-23)

## Context

DN-16 adds the first table. The app connects as a role that may read and write rows but not
change tables (SPEC-foundation §7), so something else has to run the migrations: on the dev
branch, on the branch CI makes for each run, and on production. And code that queries needs unit
tests that run its SQL: the changed-lines and mutation checks count those only, not `test/db/`.

## Who runs the migrations

1. **Void, by itself.** The dev server runs them at every start and `void db migrate` on demand,
   both with `DATABASE_URL` from `.env`: the app role, which Postgres refuses. Giving that role
   the right to change tables would give it to the Worker too.
2. **Void's `db migrate --remote`.** Takes another URL, but needs a saved Cloudflare login and
   project file. CI has neither, and shouldn't.
3. **The Worker, through `POST /__void/migrate`.** What Void does on its own platform; a deploy
   straight to Cloudflare, like ours, doesn't get that route. The Worker is the app role here as
   well, and it would be a way in from outside to the one thing it must not do.
4. **drizzle-kit's `migrate`.** Keeps its own list in its own schema, so `void db status` would
   call every migration pending.
5. **A script of ours that does what Void does** (same list, same names, one transaction per
   file) and connects as the owner. Chosen: `scripts/lib/migrations.ts`.

## What unit tests run on

1. **A fake database.** Proves that we call Drizzle, not that the SQL is right.
2. **Neon.** Real, but on the other side of a network, and it needs a secret.
3. **PGlite.** Chosen: Postgres 18 itself, compiled to run inside the test process, empty for each
   test, with our own migrations applied by our own runner. Apache-2.0, no dependencies and no
   install script; a dev dependency only.

## Consequences

- `pnpm db:migrate` is the one way in, and it refuses every role but `driftnet_owner`: a table
  made by another role would give the app no rights on it.
- A deploy has a step before it: migrate, then `void deploy --skip-migrations`. So a migration must
  suit the version that is still live while it runs.
- Void's dev-server plugin is left out in `vite.config.ts`. `test/void-patch.test.ts` fails when an
  upgrade renames that plugin or gives our kind of deploy the migrate route.
- `void deploy` checks every migration, but only after ours have run on production. Its two checks
  run in the unit tests instead: no `DROP` and the like without `-- void:allow-destructive`
  (`scripts/lib/migrations.test.ts`), and nothing left for `void db generate` to write
  (`test/schema.test.ts`, which also compares the finished tables with the code).
- A migration waits at most 5 seconds for a table in use, then fails and leaves nothing behind.
- The app may read the list of migrations that ran, and can't change it.
- PGlite has one connection and one role. Locks, races and rights are tested in `test/db/`, on Neon.
