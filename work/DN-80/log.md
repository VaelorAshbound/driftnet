### 2026-12-25T21:35:51Z
Created.

### 2026-12-25T22:01:51Z
Owner 2026-12-25: exception W14 approved (src/server/jobs.test.ts, one started job becomes two). The label stays the owner's.

### 2026-12-25T23:38:06Z
lead.list has no leavesAt yet: add it to LeadRow here (contract.ts, list/list.ts).

### 2026-12-26T00:12:35Z
Notes: delete those with removed_at more than a day ago; they hold nothing and don't count.

### 2026-12-26T05:48:59Z
phase: backlog -> build

### 2026-12-26T05:48:59Z
The job is merged as #240 and #241, approved by a separate reviewer in round 2 and with 19 green checks. It doesn't run yet: switching it on changes one count in src/server/jobs.test.ts (exception W14, not in CONSTRAINTS.md yet), which only the owner commits. Open for the owner: a lead dismissed by a wrong tap whose last sighting is over 90 days old goes the same night; count its days from the dismissal too? A nit for the runbook: leads.forget.notes is tried again by the runner's next attempt, not by itself.

### 2026-12-26T10:04:34Z
phase: build -> done

### 2026-12-26T10:04:34Z
Switched on in the code as #255 with the owner's label; it runs after the next deploy. The days are 60 and 30 since DN-94. Evidence: src/server/jobs.test.ts (runs nightly, leads.forget.finished), e2e/jobs.spec.ts (on the Jobs screen, Done), job.ts writes how many went as the run's summary, push/job-failed.test.ts (any job that gives up is told), docs/runbooks/leads-forget.md.
