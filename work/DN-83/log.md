### 2026-12-25T21:49:27Z
Created.

### 2026-12-25T22:01:51Z
Owner 2026-12-25: yes to making db a required check on main; save the old ruleset first.

### 2026-12-25T22:07:46Z
Test added in scripts/ci-jobs.test.ts; it fails on four planted weakenings (skipped for the owner, a step that may fail, waiting for another job, tests replaced). No assertion on main changed. check:task 0, 3252 tests; zizmor clean. Old ruleset 29364419 on main: one required check, context constraints, integration_id 15368, strict false; to undo DN-83, remove the db entry again.
