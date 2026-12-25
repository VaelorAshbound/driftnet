// Once an hour (crons/tick.ts): starts what is due by itself, and picks up
// what a lost message or a dead Worker left behind.
import { and, asc, eq, lt } from "void/db"
import { askIfCapNear } from "../ai-spend/cap-near.ts"
import { reconcileIfNeeded } from "../ai-spend/reconcile.ts"
import { timedQuery } from "../db.ts"
import { log } from "../log.ts"
import { tellOfFailures } from "../push/job-failed.ts"
import { tellHeld } from "../push/summary.ts"
import { jobRuns } from "../schema.ts"
import type { JobRunId, JobsDeps } from "./define.ts"
import { announce, enqueueAny } from "./enqueue.ts"
import { endLost } from "./run.ts"
import { lastSlot } from "./schedule.ts"

/** A message can be a little late without being lost. */
const LATE_MS = 10 * 60 * 1000
const MAX_AT_ONCE = 100

/** Says it again for runs that should have started. If the first message
 *  does come, one of the two starts nothing. */
async function announceLate(deps: JobsDeps): Promise<number> {
  const before = new Date(Date.now() - LATE_MS)
  const late = await timedQuery("foundation.jobs.late", () =>
    deps.db
      .select({ id: jobRuns.id, attempt: jobRuns.attempt })
      .from(jobRuns)
      .where(and(eq(jobRuns.status, "queued"), lt(jobRuns.dueAt, before)))
      .orderBy(asc(jobRuns.dueAt))
      .limit(MAX_AT_ONCE)
  )
  for (const { id, attempt } of late)
    await announce(deps, { runId: id as JobRunId, attempt: attempt + 1 })
  return late.length
}

/** Asks for the slot each job was due at last. The slot is in the key, so it
 *  runs once, and one that a missed hour skipped is caught up on. */
async function startDue(deps: JobsDeps, now: Date): Promise<number> {
  let started = 0
  for (const job of deps.jobs) {
    if (!job.schedule) continue
    const slot = lastSlot(job.schedule, now).toISOString()
    const asked = await enqueueAny(deps, job, {}, { idempotencyKey: slot })
    if (asked.ok && !asked.isDuplicate) started++
  }
  return started
}

export async function tick(deps: JobsDeps, now: Date): Promise<void> {
  const lost = await endLost(deps.db)
  const late = await announceLate(deps)
  const started = await startDue(deps, now)
  // Last, and never in the way of the work itself.
  const looks = [
    ["push.hourly.failed", tellOfFailures],
    ["push.hourly.failed", tellHeld],
    ["spend.hourly.failed", reconcileIfNeeded],
    ["spend.hourly.failed", askIfCapNear],
  ] as const
  for (const [event, look] of looks)
    await look(deps, now).catch((error: unknown) => log.warn(event, { error }))
  log.info("job.schedule.ticked", { started, late, lost })
}
