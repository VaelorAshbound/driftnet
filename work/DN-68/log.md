### 2026-12-25T21:35:51Z
Created.

### 2026-12-25T23:18:58Z
Built test-first. changed_at is written by one expression (changed.ts) that also gives the transaction 30 s (transaction_timeout, set local); readers leave out the last minute, so a slow write can't land behind a cursor. Compared as a pair with the cursor, so the index starts there (or() would read from its beginning; readSightings and foundation's job list still do that, within one lead or few rows). On the dev branch: a slow transaction is found later, one over 30 s ends with 25P04 and leaves nothing.

### 2026-12-25T23:34:16Z
Review round 1 by a separate agent: one Required (sql.raw is forbidden by our Semgrep rules; fragments now), and its three optional points taken: a test that holds clock_timestamp(), the plan test explains the real query (test/support/explain.ts), changed_at has no default, so that no insert can forget it. Accepted: a database clock that jumps back by half a minute could hide a change.

### 2026-12-25T23:52:11Z
Done: merged as #223, 19 checks green. pnpm check:task (3,742 tests), test/db/leads-changes.test.ts 2/2, two review rounds, the second clean.

### 2026-12-25T23:52:11Z
phase: backlog -> done
