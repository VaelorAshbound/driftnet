### 2026-12-26T05:30:54Z
Created.

### 2026-12-26T05:30:54Z
phase: backlog -> build

### 2026-12-26T05:30:54Z
Read all 34 files with code-simplification. Six places: site and identity helpers were spread over record.ts, update.ts and take-apart.ts, now record/site.ts; isOnRequest instead of the same test three times; seeing an item again is a function of its own; forgetThese without a cast; refuseAll without a swapped array; addLead without a nested ternary. Left as it is on purpose: join/merge.ts and siteBefore, which are hard because the rule is, and every order of joining is tried in a test.

### 2026-12-26T05:34:42Z
phase: build -> review

### 2026-12-26T06:26:00Z
Review: approved. 156 tests on the old and the new code ran the same 6,882 queries in the same order. Its findings: a wrong id in take-apart.ts (leadId for cameWithId) that no test noticed, older than this change: test added, it fails with the wrong id. Two names tidied. Left: record/site.ts on Stryker's critical list, once a run for each file exists (DN-87).

### 2026-12-26T06:26:00Z
phase: review -> done
