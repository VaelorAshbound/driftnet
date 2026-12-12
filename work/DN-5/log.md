### 2026-12-12T12:45:58Z
Created.

### 2026-12-12T13:29:35Z
From DN-29: wire the Neon branch cap into CI (CONSTRAINTS.md 'Switched on in DN-5'): GitHub secrets NEON_API_KEY and NEON_PROJECT_IDS (app project and the CI project), run 'node scripts/neon-branches.ts' in check:full and '--room 1' before any CI step creates a branch; delete PR branches on PR close. Move the row into 'Enforced numbers' in the same PR.

### 2026-12-12T14:27:17Z
From DN-20: feed the real Drizzle tables into the personal-data inventory test (src/modules/foundation/personal-data.test.ts, last test): getTableConfig over every src/modules/*/schema.ts table -> { table, columns }, then checkInventory(tables, PERSONAL_DATA) must be []. Add each new table's personal columns to PERSONAL_DATA in the same task.

### 2026-12-12T15:50:54Z
Owner 2026-12-12 'go DN-5': approved creating Neon projects driftnet (aws-us-east-1) and driftnet-ci, a Hyperdrive, and 2 GitHub secrets; show what the setup script creates before running it. Plan: PR1 provisioning script + run, PR2 void/db + health + test:db, PR3 CI DB job.

### 2026-12-12T15:50:54Z
phase: backlog -> build

### 2026-12-12T15:56:40Z
PR1 code done on feat/dn-5-neon-setup (2 commits, not pushed): pg pinned; scripts/lib/scram.ts (RFC 7677 vector test), scripts/lib/db-roles.ts, scripts/neon-setup.ts (--plan/--apply). check:task exit 0, 249 tests. Proposed to owner: Hyperdrive TLS 'require' (WebPKI-validated per CF docs) instead of pinning Neon's CA (Neon docs: root changes; moved RSA->ECDSA Dec 2026). Waiting for owner 'run setup' before --apply.

### 2026-12-12T15:57:33Z
Owner 2026-12-12 'run setup': approved --apply with Hyperdrive TLS require (no pinned CA).

### 2026-12-12T16:03:09Z
Setup ran 2026-12-12 (after 2 fixes: Neon refuses SCRAM verifiers; reset-password refuses passwordless roles -> throwaway SQL password then API reset). Created: Neon project driftnet = empty-hat-11144166 (aws-us-east-1, PG 18, 0.25-1 CU, suspend default), role app on main (SQL), branch dev = br-noisy-silence-aw2e1m5f, Hyperdrive driftnet = f98abb5d1e5443d2bc8c684017a9d2a2 (main, user app, caching disabled, TLS require), .env (600) DATABASE_URL + DATABASE_URL_OWNER (dev). Verified live (scratchpad script, booleans only): app select 1 ok; rolsuper/createdb/createrole/bypassrls/replication false; not in neon_superuser; create table/temp table/schema -> 42501; dev app and dev owner passwords rejected on main (28P01) => AC 'dev password differs from main' met. Decision (owner): Hyperdrive TLS require, no pinned CA (replaces 'Neon's CA' in description). Gotchas added. Next: push PR1 (ask), then PR2 void/db + health + test:db.

### 2026-12-12T16:14:07Z
Owner 2026-12-12 chose (a) on review R2: keep the main app password (cf --body argv exposure limited to root-only audit log + transient /proc); document the limit in the script. Fixing in PR1: R1 role check, JSON parse leak, password-free host lookup, ROLLBACK, chmod-first, header notes, parseArgs/setupStatements tests. Moved to PR2 first migration: revoke default EXECUTE on functions from PUBLIC, app statement_timeout + connection limit.

### 2026-12-12T16:16:51Z
Review fixes (PR #15): role check from pg_roles/pg_auth_members after each reset (checkAppRole); JSON parse errors get fixed messages (V8 quotes input); host from neon api endpoints (no password); ROLLBACK can't hide error; .env chmod before write; parseArgs + setupStatements tested; header notes (argv limit, main owner pw not kept, no resume after dev branch). Live checks found 2 real bugs: (1) node-postgres returns name[] as string -> cast ::text, fail closed if not array; (2) Node happy-eyeballs 250 ms attempt < ~370 ms TCP to us-east-1 -> intermittent AggregateError ETIMEDOUT (the earlier 'empty error'); script sets 2500 ms. For PR2: test:db and vite dev need NODE_OPTIONS=--network-family-autoselection-attempt-timeout=2500 (or setDefault in setup). Live: dev app memberof [] -> limited; hostFor matches .env host.

### 2026-12-12T16:27:40Z
Follow-up review approved fix commit; optional items fixed (554f43c): check reads direct privileges (db CREATE/TEMP, public CREATE), adopted app role checked before grants, --project id validated. PR #15 merged 2026-12-12 as 6a15e4b; main CI green. PR1 of 3 done. Next: PR2 (void/db, /api/health DB, test:db with 2.5 s connect attempt timeout, db.query.failed/slow, first migration: revoke default EXECUTE on functions from PUBLIC, app statement_timeout + connection limit, personal-data inventory from real tables).

### 2026-12-12T16:43:56Z
PR2 (branch feat/dn-5-db-health): void/db on Postgres via HYPERDRIVE (5e4ad40), timedQuery (9fd084b), /api/health pings DB as app (60e2add), pnpm test:db (c39d011). Evidence: curl localhost:3500/api/health -> 200 {status ok} x3 (dev branch, ~1.8 s each: fresh TLS per request from here, logged foundation.db.slow); pnpm test:db 7/7 (select 1 as app; table/temp/schema/role/pg_authid -> 42501 logged); check:full exit 0, 302 tests, changed lines 100%, e2e 2/2, PR size 555. Decisions: event names foundation.db.failed/slow (module.thing.outcome, not db.query.*); health success body kept {status ok} (floor guard flagged changing the old assertion; unchanged contract needs no approval), 503 {status down}; resolve.tsconfigPaths replaced by explicit aliases (void/db .d.ts trap); Miniflare local Hyperdrive string = placeholder. Left: CI DB job (PR3); role hardening (revoke default function EXECUTE, app statement_timeout + connection limit) as its own small PR: role-level SQL on main and dev as owner.

### 2026-12-12T17:04:25Z
PR #16 review (code-reviewer): 0 Critical, 1 Required, fixed in 2 commits: test:db reads TEST_DATABASE_URL or .env DATABASE_URL only (never the shell's), setup refuses unless current_user = app, probes in begin/rollback; health sync-throw -> 503, timer/no-store tests, comment. Guards checked: shell URL elsewhere -> 7/7 on dev; owner URL -> refused; no .env -> clear message. check:full exit 0, 303 tests, PR size 601. Deferred: health rate limit or WAF + Hyperdrive smoke test + no DATABASE_URL secret on the Worker (DN-6); owner URL out of .env, and vp dev applying migrations as app (migration PR); note that the first query of a request includes connect time in durationMs.

### 2026-12-12T17:09:02Z
PR #16 merged 2026-12-12 as a9f36b4; main CI green. PR2 of 3 done. Next: PR3 CI DB job (driftnet-ci Neon project with scoped key, branch per run via own script with ::add-mask::, delete in separate job, TEST_DATABASE_URL to test:db, GitHub secrets NEON_API_KEY + NEON_PROJECT_IDS: owner-approved). Then small role-settings PR.

### 2026-12-12T17:12:06Z
Owner 2026-12-12 'go' on PR3 plan: CI Neon key scoped to driftnet-ci only (a leaked CI key can't reach production); so CI's NEON_PROJECT_IDS = the CI project and CI counts only its branches toward the 5-branch cap (production's change only via the owner-run setup script). CI branches ci-<run> with Neon expires_at +1h as backstop, deleted by a separate always() job; DB test sharding deferred until test:db > ~1 min (1 file today). Setup commands shown before running.

### 2026-12-12T18:29:10Z
PR 3 setup run: Neon project driftnet-ci (frosty-dawn-69657229) with app role on main; GitHub environment neon-ci with NEON_API_KEY (key driftnet-ci-github, limited to that project) and NEON_PROJECT_IDS. CONSTRAINTS.md branch-cap move goes in its own PR (floor guard needs the owner label).

### 2026-12-12T18:43:31Z
PR 3 review (0 Critical, 2 Required) fixed in 7e68afc, 0e01fd8: Dependabot skip; runCreate with ordering tests; URL as step output for the test step only; recount after create; branch id check; delete retries 423/5xx; API key output check; AGENTS.md test:db line. check:task 355 tests, zizmor auditor 0. CONSTRAINTS.md row still goes in its own PR.

### 2026-12-12T18:51:22Z
#17 merged as b9dae81; main CI green (constraints, db, db-cleanup); driftnet-ci back to main only. neon-setup --ci split into feat/dn-5-ci-setup (213 lines) after #17 hit 1006 lines. Remaining for DN-5: that PR, then the CONSTRAINTS.md branch-cap row (owner label).

### 2026-12-12T19:02:43Z
#18 review (0 Critical, 0 Required) optional findings fixed: repo named and checked first, environment created only if missing, rerun rotates and revokes older CI keys, new key revoked if gh secret set fails. Checked read-only against live gh/neon output. Nit not done: checkAdoptable's default name stays, since making it required would rewrite main's test assertions.

### 2026-12-12T19:11:20Z
#18 focused review of key revocation (0 Critical, 1 Required) fixed: failure output never suggests revoking the key in use or deleting a continued-in project; revoke only if the new key is listed; rerun advice when gh secret set fails; org_id check; paginated environments. Live read-only checks pass. check:task 379 tests.

### 2026-12-12T19:16:34Z
#18 merged as c6f612f, main CI green. Last DN-5 change prepared on chore/dn-5-constraints-neon: Neon branch-cap row moved from 'Switched on in DN-5' into Enforced numbers (CI db job, ci-neon-branch.ts create, recount after). Floor guard flags it as expected; owner commits with FLOOR_CHANGE_APPROVED=DN-5 and labels the PR floor-change-approved/DN-5.

### 2026-12-12T19:25:27Z
DN-5 done. #19 merged as c4ab179 with the owner's label floor-change-approved/DN-5 (label created this session); main CI green, floor guard 'allowed by owner-approved DN-5'. All 7 acceptance boxes checked with evidence in this log. Merged PRs: #15 6a15e4b, #16 a9f36b4, #17 b9dae81, #18 c6f612f, #19 c4ab179. Follow-up filed: role hardening. Next in plan: DN-6 first deploy.

### 2026-12-12T19:25:27Z
phase: build -> done
