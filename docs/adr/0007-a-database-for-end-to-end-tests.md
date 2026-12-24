# ADR 0007: End-to-end tests bring their own Postgres

Status: accepted (DN-17, 2026-12-24)

## Context

From DN-17 on, every screen is behind a sign-in, and a sign-in needs a database with an owner in
it. The end-to-end tests and Lighthouse run the built Worker. Until now nothing they looked at
needed a database: in CI the Worker had none, on the owner's machine the dev branch from `.env`.

## Options

1. **The dev branch.** The database allows one owner, so tests and the owner's own dev account
   would share it, and two runs at once would sign each other out. CI has no address for it.
2. **A Neon branch for each run,** as the `db` job makes. Real, but it needs a secret in the jobs
   that run browsers, Lighthouse and all their dependencies, and the DN-6 security review keeps
   secrets out of those. It is also slow from the owner's machine: a sign-in took 4 s.
3. **Postgres in a container.** GitHub offers it; the owner's machine has no Docker.
4. **PGlite behind a port.** Chosen: the Postgres 18 the unit tests already use (ADR 0006), with our
   own migrations, a made-up owner and the app role's real rights. No secret, no network, empty at
   every start, a few seconds.

PGlite's own socket server (`@electric-sql/pglite-socket` 0.3.4) lets the messages of two
connections mix, stops for good after a query that fails, and wants eight more packages. Ours
(`scripts/lib/postgres-port.ts`) is about 60 lines and gives each connection its turn.

## Consequences

- `scripts/e2e-server.ts` starts the database and the Worker together, for Playwright and for
  Lighthouse. Its password and keys are made anew each time and stay in `.e2e/` (git-ignored).
- The settings it passes win over `.env`, so an end-to-end test can't reach the dev branch. Void
  hands a previewed Worker only the keys `.env` names: without that file (CI) the script makes one
  with the names and no values.
- It is one Postgres session: locks, races and the connection limit are still tested on Neon
  (`test/db/`).
- Tests about signing in use the real screen and endpoints. All others start in a browser that is
  already signed in: the session is a row the script puts in this database, its cookie signed as
  Better Auth does (`scripts/lib/test-session.ts`). The app itself has no way in for tests.
