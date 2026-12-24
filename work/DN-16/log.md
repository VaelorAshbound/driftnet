### 2026-12-12T12:45:58Z
Created.

### 2026-12-23T18:33:37Z
phase: backlog -> build

### 2026-12-23T18:50:29Z
Design (ADR 0006): two PRs. A: the table, and who may change tables: our own runner as driftnet_owner (pnpm db:migrate, CI's branch), Void's dev-server migrations and its POST /__void/migrate left out. B: claim(). Unit tests run on PGlite (Postgres 18 in the test process), roles and races on Neon. Checked: vp dev tried to migrate as app at every start (42501), gone; Void's own deploy step on a copy of the build adds /__void/ready only; dev branch migrated, second run does nothing; pnpm test:db 13/13.
