### 2026-12-25T21:49:27Z
Created.

### 2026-12-25T22:01:51Z
Owner 2026-12-25: yes to making db a required check on main; save the old ruleset first.

### 2026-12-25T22:07:46Z
Test added in scripts/ci-jobs.test.ts; it fails on four planted weakenings (skipped for the owner, a step that may fail, waiting for another job, tests replaced). No assertion on main changed. check:task 0, 3252 tests; zizmor clean. Old ruleset 29364419 on main: one required check, context constraints, integration_id 15368, strict false; to undo DN-83, remove the db entry again.

### 2026-12-25T22:18:00Z
Review round 1 (separate agent): 1 Required, fixed. The test stayed green when test:db itself, the step's shell, quoted YAML keys or the job's defaults were weakened; it now pins the job's head, its last step, the script and the test files word for word, and 7 planted weakenings fail it. Left: with all 5 Neon branches in use, db goes red until a rerun; GitHub counts skipped as passed per its docs, a merged PR with a skipped db wasn't seen here.

### 2026-12-25T22:20:42Z
Review round 2: clean to merge. Its one optional tip taken: the whole test block of vitest.db.config.ts is pinned (a planted exclude fails).

### 2026-12-25T23:10:36Z
Ruleset 29364419 on main asks for constraints and db now (both integration_id 15368), read back from GitHub. Proof: PR #220, first with a planted failing DB test.

### 2026-12-25T23:19:32Z
Proof, first half: PR #220 with a planted failing DB test: constraints SUCCESS, db FAILURE, mergeStateStatus BLOCKED. https://github.com/VaelorAshbound/driftnet/actions/runs/51862250561 . A mistake on the way: one status command also sent a real gh pr merge for #220; GitHub refused it, main was checked and has nothing of it.

### 2026-12-25T23:27:31Z
Proof, second half: PR #220 without the planted test: constraints and db SUCCESS, mergeStateStatus CLEAN, 6 minutes. https://github.com/VaelorAshbound/driftnet/actions/runs/51863294278 . The PR stays open: closing it is the owner's. All criteria met.

### 2026-12-25T23:27:31Z
phase: backlog -> done
