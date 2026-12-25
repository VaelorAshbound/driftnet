### 2026-12-12T12:45:58Z
Created.

### 2026-12-24T22:57:11Z
phase: backlog -> build

### 2026-12-25T01:34:28Z
Merged as #152-#159. Evidence: pnpm test:db jobs 2/2 (the same key asked twice at once starts one run), run.test.ts (failed after maxAttempts, redacted), endLost and the page's 'nobody knows whether it happened', expectLogged for job.run.*. Two readings of the text: the consumer writes the failed row and does not rethrow (the row decides about retries, ADR 0011), and cron.tick is called job.schedule.ticked. Open: the cron in production, after the deploy. Small leftovers from the review: a run that something else starts while all is quiet shows only on coming back or Refresh; the page of a finished run asks every 5 s while another job runs; the hourly notice key of a mail ignores its recipient.

### 2026-12-25T10:12:43Z
In production since 2026-12-24. Live log of 2026-12-25: job.schedule.ticked every hour, and job.run.started for a run (a row in job_runs starts it).

### 2026-12-25T10:12:43Z
phase: build -> done
