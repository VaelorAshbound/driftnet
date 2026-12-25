---
id: DN-80
title: "L18: Forgotten after three months"
phase: backlog
priority: high
parent: DN-62
created: 2026-12-25T21:35:51Z
updated: 2026-12-25T21:35:51Z
---

Module: leads · Spec: SPEC-leads.md · Plan: tasks/leads/plan.md · Size: M

## Description
The nightly job `leads.forget`, and "Leaves in 5 days" in the list and on the lead's page.

## Acceptance criteria
- [ ] There on day 90, gone a day later; saved, contacted and noted ones stay; a note doesn't hold a dismissed one; a dismissed one leaves its tombstone, a new one nothing; a joined one older than 90 days stays with its lead, and one taken apart today stays another 90; a note removed a day ago is deleted
- [ ] Saving, a note or a sighting in the same moment either keeps the lead whole or says that it is gone; a dismissed one seen in that moment doesn't come back as new (DB tests); 5,000 at once finish within the job's time
- [ ] The Jobs screen shows it with how many went; made to fail, it sends the `job-failed` push, and `docs/runbooks/leads-forget.md` says what to look at first; Instrumentation: `leads.forget.finished` (asserted)

## Verification
- [ ] pnpm test:db
- [ ] vp test run src/modules/leads/forget src/server
- [ ] pnpm test:e2e jobs

## Dependencies
DN-79

## Files likely touched
- `src/modules/leads/forget/job.ts`
- `src/server/jobs.ts`
- `src/modules/leads/ui/list/*`
- `test/db/leads-forget.test.ts`
