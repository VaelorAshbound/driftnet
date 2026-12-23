### 2026-12-12T12:45:58Z
Created.

### 2026-12-23T18:33:37Z
phase: backlog -> build

### 2026-12-23T18:50:29Z
Design (ADR 0006): two PRs. A: the table, and who may change tables: our own runner as driftnet_owner (pnpm db:migrate, CI's branch), Void's dev-server migrations and its POST /__void/migrate left out. B: claim(). Unit tests run on PGlite (Postgres 18 in the test process), roles and races on Neon. Checked: vp dev tried to migrate as app at every start (42501), gone; Void's own deploy step on a copy of the build adds /__void/ready only; dev branch migrated, second run does nothing; pnpm test:db 13/13.

### 2026-12-23T19:04:54Z
claim() done, 14 unit tests on PGlite, 2 race tests on Neon: ten claims queued behind one open transaction (checked with pg_blocking_pids), then rollback: one wins, nine CONFLICT; commit: none wins. With the winner check broken on purpose: ten winners, test fails. Mutation 94% (77 of 82) before two more tests. The first mutation run (7 processes, a Postgres left behind per run) filled the laptop's memory; now 2 processes, restarted every 6 runs.

### 2026-12-23T19:08:33Z
Checks: check:task 0 (1494 unit tests, changed lines 33/33), pnpm test:db 15/15, mutation 98.8% (81 of 82; the one left changes nothing), build and size-limit 0. Not deployed; production has no table yet. Next: review, merge, then DN-47 (needs the owner's approval) before DN-17.
