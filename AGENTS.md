# Driftnet: agent guide

Driftnet is a private, single-owner lead engine: it finds leads, audits their sites, scores
them, drafts outreach the owner approves with one tap, and tracks replies, deals and
payments. A PWA at app.runtimedrift.dev, built on Cloudflare Workers. This repository is
**public**: treat everything you commit as published.

## Read first, in this order

1. This file, then **`CONSTRAINTS.md`** (the enforced quality bar; written in DN-29 with
   the `/agent-skills:constraints` command, which runs the
   `agent-skills:constraint-driven-development` skill).
   Read it before writing code. Never weaken it to make a change pass.
2. `CAPABILITY-MAP.md`: the 14 modules, their ids and the allowed dependency direction.
3. The spec of the module you're working on, `SPEC-<module-id>.md`. Load only the
   sections your task needs.
4. The module plan, `tasks/<module-id>/plan.md`: the ordered task list and checkpoints.
5. Your task: `wi show DN-<n>` (acceptance criteria, verification, files, log).
6. `~/Projects/gotchas.md` (on the owner's machine): read the sections for every tool
   your task touches. They are traps that already cost time here.

## Session start and handoff

- **Start:** read the five items above, then `git status`, `git log --oneline -5` and
  `wi list` (open items only; `wi show <id>` for done ones). Uncommitted changes under
  `work/` are usually `wi` bookkeeping from the task in progress. Re-run the task's verification if the code moved since its last log entry.
  Never infer an approval from memory: approvals are recorded in `wi log` or in a spec's
  `Status:` line.
- **During:** one task at a time, test first (RED → GREEN), small commits that name the
  task id (`feat: … (DN-12)`).
- **Stop only at a task boundary.** Before ending, record in `wi log <id>`: what is done,
  the exact verification commands and their results, files changed, whether the work is
  committed, open questions, and the next task. `wi set <id> --phase done` only when every
  acceptance box is checked with evidence.

## Commands

```
pnpm install            install (runs `prepare`: Vite+ git hooks, `void prepare`, class tables)
vp dev                  dev server on http://localhost:3500
vp check                format, lint, type check  (vp check --fix to format;
                        check:fast adds --deny-warnings: a warning blocks)
vp test run             unit tests (Vitest 5 via Vite+)
vp build                production build (Worker + client)
pnpm check:fast         commit-time constraints (pre-commit hook runs it)
pnpm check:task         check:fast + tests with coverage + changed-line coverage:
                        run before handing any task back
pnpm test:e2e           build, then Playwright against the Worker in workerd
                        (`vp preview`; server console in .e2e/server.log),
                        with its own Postgres and a made-up owner, new at
                        every start (scripts/e2e-server.ts, ADR 0007)
pnpm test:browser       every component in real Chromium, both themes: axe,
                        contrast measured on the drawn pixels, focus, motion
                        (*.browser.test.tsx; 2-3 min, so not in check:task:
                        run the files you touched, and all before a PR)
pnpm check:base         check:task + build, size, security, PR size
pnpm check:mutation     breaks changed money-and-safety code on purpose and
                        counts what the tests notice. Hot and hungry: leave it
                        to CI, which runs it in parts
pnpm check:full         everything CI runs: check:base, mutation, browser
                        tests, e2e, Lighthouse. CI runs those parts side by
                        side; a new check goes into one of them
                        (scripts/ci-jobs.test.ts)
pnpm test:db            DB tests as the app role (test/db/): locally against the
                        dev branch (TEST_DATABASE_URL, or DATABASE_URL from .env,
                        never the shell's DATABASE_URL; not part of check:task);
                        in CI's db job against a fresh branch of the separate
                        driftnet-ci project (scripts/ci-neon-branch.ts)
pnpm db:migrate         runs the migrations a database hasn't had, as the owner role
                        (the app's may not change tables): the dev branch from
                        .env, or the one MIGRATE_DATABASE_URL names. CI does the
                        same on its own branch. Production: part of a deploy,
                        with the owner's yes, before `void deploy
                        --skip-migrations`:
                        MIGRATE_DATABASE_URL="$(neon connection-string main
                        --project-id <id> --role-name driftnet_owner
                        --database-name driftnet)" pnpm db:migrate
pnpm owner:create       makes the one account, on the dev branch: asks for the
                        email and password, shows a QR code for the
                        authenticator app and ten backup codes. The owner runs
                        it, in a normal terminal. For production (after its
                        migrations, before the deploy) name the database with
                        MIGRATE_DATABASE_URL as above: it also gives the Worker
                        its BETTER_AUTH_SECRET, which nobody sees
pnpm live-check         after a deploy: asks the live app what a visitor would and
                        checks that every page leads to the sign-in page,
                        headers, caching, the https redirect, robots, the
                        service worker (not the emergency one) and every
                        URL in its precache list, that the live version is
                        the build in dist/ (run it right after the deploy),
                        that Turnstile refuses a made-up token, the
                        owner's DB health check (LIVE_HEALTH_TOKEN from the shell or
                        .env: the production HEALTH_TOKEN, sent only to
                        https://app.runtimedrift.dev or this machine), scripts
                        or styles without the page nonce (fresh per request),
                        and the patched-out Void routes. Other host:
                        `pnpm live-check -- --origin <URL>`. Never prints a body
                        or the token.
pnpm emergency-check    before an emergency deploy (ADR 0002): builds with
                        DRIFTNET_SW_KILL=1 and checks that pages clear the site's
                        data and /sw.js is the kill worker, then that a normal
                        build, which it leaves in dist/, does neither
pnpm lighthouse         Lighthouse CI, mobile, three runs each of Today and
                        Leads (signed in; Leads with 25 made-up ones and
                        compressed, ADR 0017) and the sign-in page, against
                        the built Worker (run `vp build` first; check:full does)
pnpm lighthouse:live    the same against the live sign-in page, the only one a
                        visitor gets: run it with `pnpm live-check` after every
                        deploy
pnpm a11y:live          the axe spec (e2e/a11y.spec.ts) against the live sign-in
                        page, after every deploy too
                        (playwright.live.config.ts: no local server, only
                        that spec)
```

What each check enforces and why: `CONSTRAINTS.md`.

Added by later tasks (see the plan): `void deploy --platform cloudflare --skip-migrations`
(DN-6, owner approval each time). The Cloudflare account comes from `void.lock.json`, which is
git-ignored to keep the account id private: in a fresh checkout set
`CLOUDFLARE_ACCOUNT_ID`, then run `void connect --platform cloudflare` once so
`void secret` targets Cloudflare too.

Zone settings the live check can't see (minimum TLS version, WAF rate-limit rule,
billing notifications) are checked by hand in the Cloudflare dashboard after each
change to them.

Database code: run every query through `timedQuery("<module>.<thing>", …)` from
`#/modules/foundation` (logs `foundation.db.failed` with the SQLSTATE and
`foundation.db.slow`, never SQL or params). `void/db` only loads inside the Worker
(dev, build): code that queries takes the database as an argument. Its unit tests pass a
real, empty one (`freshDatabase()`, `test/support/database.ts`); roles and races are
tested in `test/db/`, against Neon with `pg`.

The app's role has limits (DN-30, set in a migration): a query stops after 10 seconds, and work
that needs longer runs `set local statement_timeout` in its transaction. A function a migration
makes needs `GRANT EXECUTE … TO "app"` there, or the app can't run it.

A new table or column (ADR 0006): change `src/modules/<id>/schema.ts`, then
`pnpm exec void db generate`, give the file a name and the same one to its `tag` in
`db/migrations/meta/_journal.json`, `vp fmt db`, `pnpm db:migrate`, `pnpm test:db`. Never
edit a migration that has run anywhere but your own dev branch. `db:migrate` refuses a
database that has had a migration this checkout lacks: on the dev branch, switch to the newer
code, or undo what that file did and delete its row from `_void_migrations`, as the owner.

What the schema can't say (a right, a limit) goes into an empty migration: `pnpm exec
drizzle-kit generate --custom --prefix=timestamp --name=<name> --dialect=postgresql
--schema=./db/schema/index.ts --out=./db/migrations`.

## Stack

TypeScript 7, React 19.3 with the Rust React Compiler (`panicThreshold: "all_errors"`),
TanStack Start + Router + Query + Form, Vite+ (`vp`) on pnpm 12, Node 24, Void 1.14 in
framework mode on Cloudflare Workers, Hono at `/api/*`, oRPC 1.17, Neon Postgres via
Hyperdrive + Drizzle (`void/db`), Better Auth, Resend, AI SDK + OpenRouter, Tailwind v4 +
restyled shadcn/ui, Vitest, Playwright. Exact versions: `pnpm-workspace.yaml` (catalog,
exact pins, at least one day old).

## Layout

```
src/server.ts              Worker entry: /api/* → Hono (src/server/api.ts), rest → Start
src/routes/                TanStack Start file routes
src/modules/<module-id>/   one folder per module: index.ts (server API for other
                           modules), contract.ts (oRPC contract for the UI), client.ts
                           (what other modules' screens use, ADR 0015), schema.ts,
                           ui/, tests beside the code
src/lib/                   pure shared helpers, no DB imports
test/                      cross-cutting tests (compiler, boundaries, privacy)
work/                      wi items (DN-*)        tasks/  module plans
private/                   local only, git-ignored: never reference its contents
```

## Conventions

- **Module boundary:** import another module only through `#/modules/<id>`,
  `#/modules/<id>/contract` or, in screens, `#/modules/<id>/client`, and only in the direction `CAPABILITY-MAP.md` allows.
- **Errors:** expected outcomes are values (`{ ok: false, reason }`); bugs and
  infrastructure failures throw. API errors use the shared codes in SPEC-foundation C0.
- **Data:** UUIDv7 branded ids; money in integer cents; `timestamptz`/`Date`; cursor
  pages; updates carry `expectedVersion`; retried writes carry an `idempotencyKey`
  derived from the intent.
- **Untrusted input** (third-party APIs, scraped pages, public forms, AI output) is
  parsed with Zod where it enters. Strip `\p{Cf}` (except U+200C/U+200D) before any AI
  model sees text.
- **Secrets never go in URLs.** Workers traces store every inbound and outbound URL
  with its query string. Outbound API keys and tokens go in headers
  (`Authorization`, `X-Goog-Api-Key`); links we send carry no long-lived token.
- **Instrumentation:** every production feature logs named events
  (`module.thing.outcome`, with `requestId`, `runId` for jobs, never personal data) and
  its tests assert them with `expectLogged()` (from DN-20).
- **React Compiler limits:** no `finally`, no `??=`/`||=`/`&&=` in components, no lint
  suppressions of React rules, no `Date.now()` in render.
- **Formatting:** no semicolons, double quotes, 2 spaces, width 80 (`vp check --fix`).
  Markdown, `work/`, `tasks/`, `docs/` are not formatted by the tool: keep them tidy by hand.
- Before using a library API you haven't used in this repo, read its current docs.

## Boundaries

- **Always:** run `vp check` and `vp test run` (and the task's own checks) before a
  commit; pin new dependencies exactly in the catalog and review the lockfile diff;
  reference the wi id in every commit; add new traps to `~/Projects/gotchas.md`.
- **Ask the owner first:** deploys, pushes, anything sending email or push notifications
  to anyone but the owner, new paid services, DB schema changes in another module,
  changing the domain layout, weakening any check.
- **Never:** read or touch `~/Projects/undertow`; commit secrets, `.env` or anything from
  `private/`; put the owner's legal name, location, business partners or income figures
  in the repo (the privacy scan in `.vite-hooks/` blocks known terms; don't rely on it
  alone); render the legal name on any public surface; bypass the AI spend cap; skip,
  delete or loosen a test to get green; use `--no-verify`; set `FLOOR_CHANGE_APPROVED`
  (only the owner does, for a change to `CONSTRAINTS.md` they approved).

## Working with the owner

The owner reads in short sessions, often on a phone, and English is not their first
language. Lead with the next action, number steps, give concrete time estimates, and
restate where we are in the plan. Some steps only the owner can do: running `/prototype`
(DN-11, DN-12: hand them the brief), typing secrets into a normal terminal, approving
checkpoints and deploys.
