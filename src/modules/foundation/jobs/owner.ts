// What the owner sees of the jobs, and may do about a failed one.
import {
  and,
  count,
  desc,
  eq,
  inArray,
  isNull,
  lt,
  min,
  not,
  or,
  sql,
} from "void/db"
import type { z } from "zod"
import { type Page, toPage } from "#/lib/page.ts"
import type { JobRun, JobsInput, JobsOverview } from "../contract.ts"
import { timedQuery } from "../db.ts"
import { log } from "../log.ts"
import { jobRuns } from "../schema.ts"
import type { Job, JobRunId, JobsDeps } from "./define.ts"
import { announce } from "./enqueue.ts"
import { isPast } from "./past.ts"
import { endLost } from "./run.ts"
import { nextSlot } from "./schedule.ts"

const SHOWN = {
  id: jobRuns.id,
  jobId: jobRuns.jobId,
  status: jobRuns.status,
  attempt: jobRuns.attempt,
  createdAt: jobRuns.createdAt,
  dueAt: jobRuns.dueAt,
  startedAt: jobRuns.startedAt,
  endedAt: jobRuns.endedAt,
  summary: jobRuns.summary,
  errorCode: jobRuns.errorCode,
  errorText: jobRuns.errorText,
  dismissedAt: jobRuns.dismissedAt,
}
type Shown = Pick<typeof jobRuns.$inferSelect, keyof typeof SHOWN>

/** The row, with what its job says about itself. */
function toRun(jobs: readonly Job[], row: Shown): JobRun {
  const { id, dismissedAt, ...run } = row
  const job = jobs.find((one) => one.id === run.jobId)
  return {
    ...run,
    runId: id as JobRunId,
    // One that was taken out since has no name of its own.
    title: job?.title ?? run.jobId,
    maxAttempts: job?.maxAttempts ?? run.attempt,
    isDismissed: dismissedAt !== null,
  }
}

const ONLY = {
  "needs-you": and(eq(jobRuns.status, "failed"), isNull(jobRuns.dismissedAt)),
  unfinished: inArray(jobRuns.status, ["queued", "running"]),
}

type Deps = Pick<JobsDeps, "db" | "jobs">

/** Those of the hour start some minutes past it (crons/tick.ts). */
const STARTED_BY_MS = 10 * 60_000
const DAY_MS = 24 * 60 * 60_000

export async function listRuns(
  { db, jobs }: Deps,
  { only, jobId, cursor, limit }: z.output<typeof JobsInput>
): Promise<Page<JobRun>> {
  // The hourly look does this too; who looks now shouldn't have to wait.
  if (!cursor) await endLost(db)
  const rows = await timedQuery("foundation.jobs.list", () =>
    db
      .select(SHOWN)
      .from(jobRuns)
      .where(
        and(
          not(isPast() ?? sql`false`),
          only && ONLY[only],
          jobId === undefined ? undefined : eq(jobRuns.jobId, jobId),
          cursor &&
            or(
              lt(jobRuns.createdAt, cursor.createdAt),
              and(
                eq(jobRuns.createdAt, cursor.createdAt),
                lt(jobRuns.id, cursor.id)
              )
            )
        )
      )
      .orderBy(desc(jobRuns.createdAt), desc(jobRuns.id))
      .limit(limit + 1)
  )
  const { items, nextCursor } = toPage(rows, limit)
  return { items: items.map((row) => toRun(jobs, row)), nextCursor }
}

export async function readRun(
  { db, jobs }: Deps,
  runId: JobRunId
): Promise<JobRun | undefined> {
  await endLost(db)
  const [row] = await timedQuery("foundation.jobs.read", () =>
    db.select(SHOWN).from(jobRuns).where(eq(jobRuns.id, runId))
  )
  return row && toRun(jobs, row)
}

export async function readOverview({ db, jobs }: Deps): Promise<JobsOverview> {
  const countOf = async (only: keyof typeof ONLY) => {
    const [row] = await timedQuery("foundation.jobs.count", () =>
      db
        .select({ runs: count(), firstDueAt: min(jobRuns.dueAt) })
        .from(jobRuns)
        .where(ONLY[only])
    )
    return { runs: row?.runs ?? 0, firstDueAt: row?.firstDueAt?.getTime() }
  }
  const [needsYou, unfinished] = await Promise.all([
    countOf("needs-you"),
    countOf("unfinished"),
  ])
  const now = new Date()
  const all = jobs.map(({ id, title, schedule }) => ({
    jobId: id,
    title,
    schedule: schedule
      ? { every: schedule.every, nextAt: nextSlot(schedule, now) }
      : null,
  }))
  const starts = all.flatMap(({ schedule }) =>
    schedule ? [schedule.nextAt.getTime() + STARTED_BY_MS] : []
  )
  const nextMove = Math.min(
    now.getTime() + DAY_MS,
    // One that runs was due before it started.
    unfinished.firstDueAt ?? Infinity,
    ...starts
  )
  return {
    needsYou: needsYou.runs,
    unfinished: unfinished.runs,
    quietForMs: Math.max(0, nextMove - now.getTime()),
    jobs: all,
  }
}

/** Starts a failed run again, from its first attempt. Undefined when it
 *  hasn't failed (any more): another device was faster. */
export async function retryRun(
  deps: JobsDeps,
  runId: JobRunId
): Promise<JobRun | undefined> {
  const [row] = await timedQuery("foundation.jobs.retry", () =>
    deps.db
      .update(jobRuns)
      .set({
        status: "queued",
        attempt: 0,
        dueAt: new Date(),
        startedAt: null,
        endedAt: null,
        errorCode: null,
        errorText: null,
        dismissedAt: null,
      })
      .where(and(eq(jobRuns.id, runId), eq(jobRuns.status, "failed")))
      .returning(SHOWN)
  )
  if (!row) return undefined
  log.info("job.run.retried", { jobId: row.jobId, runId })
  await announce(deps, { runId, attempt: 1 })
  return toRun(deps.jobs, row)
}

/** "I've seen it", or that taken back. Undefined as in retryRun. */
export async function dismissRun(
  { db, jobs }: Deps,
  runId: JobRunId,
  isDismissed: boolean
): Promise<JobRun | undefined> {
  const [row] = await timedQuery("foundation.jobs.dismiss", () =>
    db
      .update(jobRuns)
      .set({ dismissedAt: isDismissed ? new Date() : null })
      .where(and(eq(jobRuns.id, runId), eq(jobRuns.status, "failed")))
      .returning(SHOWN)
  )
  return row && toRun(jobs, row)
}
