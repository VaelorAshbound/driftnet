# ADR 0011: A job's run is a row, and the queue only says that it may start

Status: accepted (DN-21, 2026-12-24)

## Context

Searches, audits and sends run in the background. They must run once however often they are asked
for, be tried again when they fail, and never disappear: the owner sees every run and may start a
failed one again. Cloudflare Queues brings a message at least once, drops it after its last try
without a word, and keeps none of what happened.

## Options

1. **The queue does it:** its retries, its delays, a dead-letter queue. What the owner sees is then
   written beside it and can say something else, a message that comes twice starts twice, and a
   failed run can only be started again by sending a copy.
2. **Cloudflare Workflows.** Made for many steps that wait for days. One step with a few tries
   needs none of that, its history is not in our database, and Void's framework mode doesn't wire
   them locally.
3. **A row in `job_runs` is the run.** The message is `{ runId, attempt }`: "this attempt may start".
   One `UPDATE … WHERE status = 'queued' AND attempt = n - 1` lets one in. Tries and delays are the
   row's. **Chosen.**

A run whose Worker died stays `running`. After 16 minutes, longer than Cloudflare lets a consumer
live, it has failed with "nobody knows whether it happened". It isn't started again by itself: the
owner decides.

**What runs by itself** says so in its own definition (`schedule: { every: "day", hour: 3 }`). One
cron an hour asks for the slot each was due at last, with the slot in the key: it runs once, and one
that a missed hour skipped is caught up on. A cron per job would wake the database once for each,
and nothing would catch up. An hour, not the 15 minutes the spec allows, lets Neon sleep.

## How Void deploys it

- A deploy takes only queues and crons that have a file in `queues/` and `crons/`; `vp dev` and
  `vp preview` take only what `void.config.ts` and our entry name. So both are there, and
  `test/job-wiring.test.ts` compares them.
- It bundles those files on their own, with a second copy of our modules, and puts its handlers in
  the place of the entry's `queue` and `scheduled`. Both copies share the console, so what
  `log.ts` has written is kept on `globalThis`: or the guard of one would take the other's lines
  for a library's.

## Consequences

- Going back to a version from before the jobs can leave their queue and cron behind:
  `docs/runbooks/roll-back.md`.
- `run` must be safe to repeat: an attempt can fail after its work was done.
- A lost message costs a little over an hour at most, never a run.
- What a job was given is kept until it is done, so that a failed one can be started again: ids,
  never personal data.
