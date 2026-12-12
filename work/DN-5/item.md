---
id: DN-5
title: "F2: Database: Neon project in us-east-1, limited role, Hyperdrive, health reads the DB"
phase: build
priority: medium
parent: DN-3
created: 2026-12-12T12:45:58Z
updated: 2026-12-12T15:50:54Z
---

Module: foundation · Spec: SPEC-foundation.md · Plan: tasks/foundation/plan.md · Size: M

## Description
Create the Neon project (aws-us-east-1) with main and dev branches, an app role created with SQL (not the API) and its own password per branch, migration owner kept separate. Create the Hyperdrive with TLS `require` (WebPKI-checked; owner decision 2026-12-12, no pinned CA: Neon's root changes) and caching off, and bind it in void.config.ts. Wire void/db with the db/schema barrel, Void's three tsconfig paths repeated. DB test project with globalSetup wake-up and 10 s timeouts.

## Acceptance criteria
- [x] `/api/health` reports DB ok by running `select 1` as the app role
- [x] DB test proves the app role cannot create tables or read outside its grants
- [x] dev branch password differs from main's
- [x] CI gains the DB job: fresh branch in a separate empty Neon CI project (scoped key), created/reset/deleted by our own script with `::add-mask::`, deletion in a separate job even when tests fail, DB files sharded (done in #17, b9dae81: create and delete per run, no reset needed; sharding deferred until test:db takes more than about 1 minute, today 7 tests in seconds)
- [x] Instrumentation: DB errors log `foundation.db.failed` with the Postgres error code and no params; queries of 500 ms or more log `foundation.db.slow` (test with `expectLogged`). Renamed from `db.query.*`: event names are `module.thing.outcome`

## Verification
- [x] pnpm test:db (dev branch)
- [x] curl localhost /api/health

## Dependencies
DN-20

## Files likely touched
- `void.config.ts`
- `db/schema/index.ts`
- `src/modules/foundation/db.ts`
- `test/db/setup.ts`
- `.env (not committed)`
- `scripts/ci-neon-branch.ts`
- `.github/workflows/ci.yml`
