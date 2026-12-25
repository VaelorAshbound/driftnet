### 2026-12-12T12:45:58Z
Created.

### 2026-12-25T00:12:00Z
phase: backlog -> build

### 2026-12-25T01:34:28Z
Built and reviewed four times by a separate agent (APPROVE). pnpm test:db push 2/2; check:task 2,889 tests, changed lines 99%; browser tests 13/13 in both themes; e2e notifications, columns, a11y, update, shell, refresh, push, jobs, more on the built Worker. Kept on purpose: the trial page /spike/push with its script and token, because removing it deletes tests (needs the owner, W7). Open: the owner's phone, and the size rule for Drizzle's snapshots: no pull request with a new table fits under 1,000 lines.

### 2026-12-25T10:12:37Z
Live. The owner turned notifications on and got the test on the phone. Still open: a push about a failed job, and that its tap opens the job.

### 2026-12-25T11:54:20Z
Owner check passed in production: a made-up job (foundation.failure-test, UNKNOWN_JOB) failed at the 11:07Z tick, push.notification.sent job-failed 6 s later, it reached the phone and the tap opened /more/jobs/<that run>.

### 2026-12-25T11:54:20Z
phase: build -> done
