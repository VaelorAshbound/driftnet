---
id: DN-21
title: "F18: Jobs runtime (C3): defineJob, enqueue, job_runs, failure path, jobs screen"
phase: backlog
priority: medium
parent: DN-3
created: 2026-12-12T12:45:58Z
updated: 2026-12-12T12:45:58Z
---

Module: foundation · Spec: SPEC-foundation.md · Plan: tasks/foundation/plan.md · Size: M

## Description
Hand-declared Void queues with full Cloudflare names, dev queue() export next to the server entry, cron wrapper with try/catch logging, job_runs table, at-least-once handling with idempotency, final-attempt 'failed' row, daily cleanup cron (idempotency keys > 30 d) on a schedule ≥ 15 min. Jobs screen: list, detail, retry.

## Acceptance criteria
- [ ] DB tests: duplicate enqueue starts one run; a throwing job ends 'failed' after maxAttempts with redacted error
- [ ] A run whose claim stays in flight longer than the job may take (the Worker died, or the
      claim's answer got lost) ends as a failed run on the jobs screen, "nobody knows whether it
      happened": `claim()` alone answers CONFLICT for ever, and only logs it (DN-16 review)
- [ ] Workers test: queue consumer failure path writes the row before rethrow
- [ ] In production the test cron ran (job_runs row) after deploy
- [ ] Instrumentation: `job.run.started` / `job.run.finished` / `job.run.failed` with jobId, runId, attempt, durationMs; `cron.tick` per schedule (asserted with `expectLogged`)

## Verification
- [ ] pnpm test:db jobs
- [ ] deploy; check job_runs on main

## Dependencies
DN-16, DN-20

## Files likely touched
- `src/modules/foundation/jobs/*.ts`
- `queues/*.ts`
- `crons/*.ts`
- `src/routes/_app/more/jobs.tsx`
