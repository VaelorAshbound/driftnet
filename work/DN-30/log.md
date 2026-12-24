### 2026-12-12T19:25:27Z
Created.

### 2026-12-13T06:49:43Z
From DN-6 audit: set statement_timeout on the role (ALTER ROLE app SET statement_timeout = ...), not per session: a session SET does not survive Hyperdrive pooling. Also revoke EXECUTE from PUBLIC on pg_sleep and its variants. Must land before the first route that runs a query for an anonymous user (incl. Better Auth sign-in).

### 2026-12-24T05:47:49Z
phase: backlog -> build

### 2026-12-24T05:50:32Z
Built as migration 20261224054838_app_role_limits.sql (three commands), because DN-16 made a runner: one place, and every database gets it. Not a script, and nothing to run by hand on driftnet-ci. Values: statement_timeout 10 s; CONNECTION LIMIT 120 = twice Hyperdrive's default of 60 on Workers Paid (soft, and it may open a second pool), of the 450 both branches allow at up to 1 CU. The pg_sleep part of the DN-6 note can't be done on Neon: cloud_admin owns it and the REVOKE only warns; the 10 s limit covers it. Checked on dev in a transaction that was rolled back: pgvector and pg_trgm stay usable for the app. On dev: a 30 s query stopped after 10.3 s (57014), 12 s finished with set local statement_timeout, RESET ALL and DISCARD ALL give 10 s again. Production: not run; part of the next deploy's db:migrate, after the owner has seen the SQL. Open Hyperdrive connections keep the old values until they reconnect (idle ones close after 10 minutes).

### 2026-12-24T06:03:27Z
Merged with the owner's yes: #108, squash a9c4dea. CI green on the PR and on main (10/10 each; CI's fresh branch ran all 3 migrations). The dev branch kept the limits after its compute slept and woke (started 05:57:07Z, migration 05:48:56Z). The owner has seen the exact SQL; production still waits for the next deploy's yes. This line and the phase change go in with the next PR.

### 2026-12-24T06:03:27Z
phase: build -> done
