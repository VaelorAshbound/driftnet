### 2026-12-22T19:15:05Z
Created.

### 2026-12-22T19:22:30Z
CI split: checks, browser (2 halves), e2e (2 halves) and lighthouse run side by side; 'constraints' keeps its name (the ruleset on main asks for it) and passes only when all of them succeeded. A run took 2 min 41 s (7.5 to 9 before). Same tests as before: 22 browser files, 145 + 144 = 289 e2e. Proven with a deliberately failing test: constraints failed and GitHub showed the merge as BLOCKED; reverted. No limit changed, no check removed.

### 2026-12-23T05:30:32Z
Review by a separate agent (with the code-review-and-quality skill): the CI itself loses no check and the gate holds; 1 required finding, in scripts/ci-jobs.test.ts, which missed nine realistic edits (a commented-out step, a second matrix dimension, a hard-coded shard, a softened gate). Fixed: comments are ignored, the shards must add up, the gate is pinned word for word, and the full list of check:full's commands is pinned too (nothing guarded that before, on main either). 21 breaks tried, all caught (12 of the first 19 slipped through before). Also: the gate's limit is 1 minute, so a run still ends near the owner's 10. Open for the owner: db and the online zizmor job don't block a merge, as on main before.

### 2026-12-23T06:21:31Z
phase: backlog -> done
