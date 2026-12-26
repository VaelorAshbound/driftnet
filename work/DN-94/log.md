### 2026-12-26T08:10:38Z
Owner 2026-12-26: 60 days for a new lead, 30 after a dismissal (asked: 90 is a lot; answer to the proposal: '30 and 60?'), and 'not the same' said while joined counts for each. New column leads.status_at (additive, no default): when the status last changed; a dismissed lead from before it counts from when it was seen. Three assertions in forget/job.test.ts name the number: exception W15, the owner's to commit. test:db leads-forget 5/5, leads-apart 3/3, leads-join 3/3. Eight rules broken on purpose, each noticed.

### 2026-12-26T08:13:32Z
All parts of check:task run one by one: 4,238 tests, 17/17 changed lines, project 99.6 %; the floor guard names exactly the three lines of W15. Accessibility and web performance: nothing on a screen or in a bundle changes.

### 2026-12-26T08:21:28Z
Review 1 (separate reviewer): request changes. Taken: a lead brought back, or no longer saved, could go the same night, so its 60 days start again then (one column, status_at, for both rules; the first one, dismissed_at, only ever ran on the dev branch and is taken back there); spec criterion 5, the table and the plan name the new days; the DN-80 patches fit after this one. Not taken: a question between two that were both taken out of a third stays, nobody said anything about those two.

### 2026-12-26T08:32:25Z
Review 2: approved; two text nits taken, and the spec says how days count after a join. Final checks on that code: 4,240 tests, 20/20 changed lines, leads-forget 5/5, leads-apart 3/3, leads-join 3/3, leads-status 6/6 on Neon. Waits for the owner: approve.sh DN-94.

### 2026-12-26T08:32:25Z
phase: build -> done
