// Tells the owner that a job gave up, by a job of its own: so that it is
// tried again like any other, and the failed one's end doesn't wait for it.
import { and, desc, eq, gt, isNull, ne } from "void/db"
import { z } from "zod"
import { timedQuery } from "../db.ts"
import { defineJob, type JobRunId, type JobsDeps } from "../jobs/define.ts"
import { enqueue } from "../jobs/enqueue.ts"
import { log } from "../log.ts"
import { jobRuns } from "../schema.ts"
import { notify } from "./notify.ts"

const HOUR_MS = 60 * 60 * 1000
/** What the hourly look goes back: twice missed is still told. */
const LOOK_BACK_MS = 3 * HOUR_MS

export const tellJobFailed = defineJob({
  id: "foundation.tell-job-failed",
  title: "Tell you about a failed job",
  payload: z.object({ runId: z.uuid(), title: z.string() }),
  maxAttempts: 5,
  timeoutSeconds: 60,
  async run({ runId, title }, { db }, tools) {
    const [run] = await timedQuery("foundation.push.failed-run", () =>
      db
        .select({
          jobId: jobRuns.jobId,
          status: jobRuns.status,
          endedAt: jobRuns.endedAt,
          dismissedAt: jobRuns.dismissedAt,
        })
        .from(jobRuns)
        .where(eq(jobRuns.id, runId))
    )
    if (run?.status !== "failed" || run.dismissedAt || !run.endedAt)
      return { status: "skipped", reason: "You know, or it works again." }
    const { status } = await notify(
      { db, ...tools },
      {
        kind: "job-failed",
        title: "A job failed",
        body: `${Array.from(title).slice(0, 80).join("")}. Tap to see what happened.`,
        url: `/more/jobs/${runId}`,
        // Of one job, one an hour: the page lists the others.
        dedupeKey: `job-failed:${run.jobId}:${run.endedAt.toISOString().slice(0, 13)}`,
      }
    )
    return { status: "done", summary: status }
  },
})

type Failed = { id: string; jobId: string; startedAt: Date | null }

async function ask(deps: JobsDeps, { id, jobId, startedAt }: Failed) {
  // One that fails to tell isn't told either: it would never end.
  if (jobId === tellJobFailed.id) return
  const titles = new Map<string, string>(
    deps.jobs.map(({ id: job, title }) => [job, title])
  )
  // Nobody could run it: that would be one more failure.
  if (!titles.has(tellJobFailed.id)) return
  const title = titles.get(jobId) ?? jobId
  await enqueue(
    deps,
    tellJobFailed,
    { runId: id, title },
    // The start: a run that the owner started again can fail again.
    { idempotencyKey: `${id}:${startedAt?.toISOString() ?? ""}` }
  )
}

/** Never throws: the run has ended, whatever becomes of this. */
export async function tellOfFailure(
  deps: JobsDeps,
  run: { id: JobRunId | string; jobId: string; startedAt: Date }
): Promise<void> {
  try {
    await ask(deps, run)
  } catch (error) {
    log.warn("push.job-failed.unasked", { error })
  }
}

/** Once an hour: those of dead Workers, and those that couldn't ask. Of each
 *  job its last one: more than one an hour isn't told anyway. */
export async function tellOfFailures(deps: JobsDeps, now: Date) {
  const since = new Date(now.getTime() - LOOK_BACK_MS)
  const failed = await timedQuery("foundation.push.failures", () =>
    deps.db
      .selectDistinctOn([jobRuns.jobId], {
        id: jobRuns.id,
        jobId: jobRuns.jobId,
        startedAt: jobRuns.startedAt,
      })
      .from(jobRuns)
      .where(
        and(
          eq(jobRuns.status, "failed"),
          gt(jobRuns.endedAt, since),
          isNull(jobRuns.dismissedAt),
          ne(jobRuns.jobId, tellJobFailed.id)
        )
      )
      .orderBy(jobRuns.jobId, desc(jobRuns.endedAt))
  )
  for (const run of failed) await ask(deps, run)
}
