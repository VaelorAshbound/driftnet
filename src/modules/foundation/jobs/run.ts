// One attempt of one run, from its message to what became of it.
import { and, eq, lt } from "void/db"
import { z } from "zod"
import { idSchema } from "#/lib/ids.ts"
import { inTime, TooLate } from "#/lib/in-time.ts"
import { redactError, redactText } from "#/lib/redact.ts"
import { timedQuery } from "../db.ts"
import { log, withLogContext } from "../log.ts"
import { jobRuns } from "../schema.ts"
import { tellOfFailure } from "../push/job-failed.ts"
import {
  type JobOutcome,
  type JobRunId,
  type JobsDeps,
  MAX_DELAY_SECONDS,
  type RunnerDeps,
} from "./define.ts"
import { announce } from "./enqueue.ts"

const Message = z.object({
  runId: idSchema<"JobRun">(),
  attempt: z.int().positive(),
})

const MAX_REASON = 300
const HOUR = 60 * 60

/** 30 seconds, 2 minutes, 8, 32, then every hour. */
export const backoffSeconds = (attempt: number) =>
  Math.min(30 * 4 ** (attempt - 1), HOUR)

type Run = Pick<
  typeof jobRuns.$inferSelect,
  "id" | "jobId" | "idempotencyKey" | "payload"
> & { attempt: number; startedAt: Date }

/** This attempt is ours now; undefined when it isn't to be had. */
async function start(
  db: JobsDeps["db"],
  runId: JobRunId,
  attempt: number
): Promise<Run | undefined> {
  const startedAt = new Date()
  const [run] = await timedQuery("foundation.jobs.start", () =>
    db
      .update(jobRuns)
      .set({ status: "running", attempt, startedAt, endedAt: null })
      .where(
        and(
          eq(jobRuns.id, runId),
          eq(jobRuns.status, "queued"),
          eq(jobRuns.attempt, attempt - 1)
        )
      )
      .returning({
        id: jobRuns.id,
        jobId: jobRuns.jobId,
        idempotencyKey: jobRuns.idempotencyKey,
        payload: jobRuns.payload,
      })
  )
  return run && { ...run, attempt, startedAt }
}

/** How an attempt ended: what its row says from now on. */
type End = {
  status: "done" | "skipped" | "failed" | "queued"
  /** Of a queued one: when it tries again. */
  afterSeconds?: number
  summary?: string | null
  errorCode?: string | null
  errorText?: string | null
  /** For the log. */
  error?: unknown
}

const failed = (errorCode: string, errorText: string): End => ({
  status: "failed",
  errorCode,
  errorText,
})

/** It did its work, or there was none. */
const finished = (status: "done" | "skipped", summary = ""): End => ({
  status,
  summary: redactText(summary, MAX_REASON) || null,
  errorCode: null,
  errorText: null,
})

/** What an outcome comes to, at this attempt. */
function endOf(outcome: JobOutcome, attempt: number, isLast: boolean): End {
  if (outcome.status === "done") return finished("done", outcome.summary)
  if (outcome.status === "skipped") return finished("skipped", outcome.reason)
  const reason = redactText(outcome.reason, MAX_REASON)
  if (isLast) return failed("GAVE_UP", reason)
  // Read from another service's answer, it may be no number at all.
  const asked = Number.isNaN(Number(outcome.afterSeconds))
    ? backoffSeconds(attempt)
    : outcome.afterSeconds
  const seconds = Math.max(1, Math.ceil(asked))
  return {
    status: "queued",
    afterSeconds: Math.min(seconds, MAX_DELAY_SECONDS),
    errorCode: null,
    errorText: reason,
  }
}

function endOfThrown(error: unknown, attempt: number, isLast: boolean): End {
  const { name, code, message } = redactError(error)
  const what =
    error instanceof TooLate
      ? failed("TIMEOUT", "It took too long.")
      : failed(code ?? name, message.slice(0, MAX_REASON))
  if (isLast) return { ...what, error }
  const afterSeconds = backoffSeconds(attempt)
  return { ...what, status: "queued", afterSeconds, error }
}

async function work(
  { db, jobs, send, push, ai }: RunnerDeps,
  run: Run
): Promise<End> {
  const job = jobs.find(({ id }) => id === run.jobId)
  if (!job) return failed("UNKNOWN_JOB", "This job no longer exists.")
  const go = job.prepare(run.payload)
  if (!go)
    return failed("BAD_PAYLOAD", "What it was given doesn't fit the job.")
  const isLastAttempt = run.attempt >= job.maxAttempts
  const stop = new AbortController()
  try {
    const outcome = await inTime(
      go(
        {
          runId: run.id as JobRunId,
          attempt: run.attempt,
          isLastAttempt,
          idempotencyKey: run.idempotencyKey,
          db,
          signal: stop.signal,
        },
        { send, push, ai }
      ),
      job.timeoutSeconds * 1000
    )
    return endOf(outcome, run.attempt, isLastAttempt)
  } catch (error) {
    return endOfThrown(error, run.attempt, isLastAttempt)
  } finally {
    stop.abort()
  }
}

/** Writes down how it went; false when the run was ended by somebody else. */
async function settle(db: JobsDeps["db"], run: Run, end: End) {
  const { status, afterSeconds, summary, errorCode, errorText } = end
  const now = Date.now()
  const values = { status, summary, errorCode, errorText }
  const when =
    afterSeconds === undefined
      ? { endedAt: new Date(now) }
      : { dueAt: new Date(now + afterSeconds * 1000) }
  // A failed one may be tried again, by the owner: with what it was given.
  const rest =
    status === "done" || status === "skipped" ? { payload: null } : {}
  const write = () =>
    timedQuery("foundation.jobs.settle", () =>
      db
        .update(jobRuns)
        .set({ ...values, ...when, ...rest })
        .where(
          and(
            eq(jobRuns.id, run.id),
            eq(jobRuns.status, "running"),
            eq(jobRuns.startedAt, run.startedAt)
          )
        )
        .returning({ id: jobRuns.id })
    )
  // The work is done and only this line is missing: worth a second try.
  const rows = await write().catch(write)
  return rows.length > 0
}

/**
 * Runs what a message asks for. Throws only when the database can't be
 * asked: then nothing has started, or nobody knows how it ended, and the
 * queue may bring the message again.
 */
export async function runMessage(
  deps: RunnerDeps,
  body: unknown
): Promise<void> {
  const { success, data } = Message.safeParse(body)
  if (!success) {
    log.error("job.message.unreadable")
    return
  }
  const { runId, attempt } = data
  await withLogContext({ runId, entryPoint: "queue" }, async () => {
    const run = await start(deps.db, runId, attempt)
    if (!run) {
      log.info("job.message.ignored", { attempt })
      return
    }
    const about = { jobId: run.jobId, attempt }
    log.info("job.run.started", about)
    const end = await work(deps, run)
    const mine = await settle(deps.db, run, end)
    const durationMs = Date.now() - run.startedAt.getTime()
    if (!mine) {
      log.warn("job.run.ended-elsewhere", { ...about, durationMs })
      return
    }
    const { status, afterSeconds, errorCode, error } = end
    const line = { ...about, durationMs }
    if (afterSeconds !== undefined) {
      log.warn("job.run.retrying", { ...line, afterSeconds, errorCode, error })
      await announce(deps, { runId, attempt: attempt + 1 }, afterSeconds)
    } else if (status === "failed") {
      log.error("job.run.failed", { ...line, errorCode, error })
      await tellOfFailure(deps, run)
    } else log.info("job.run.finished", { ...line, outcome: status })
  })
}

/** Longer than Cloudflare lets a consumer live. */
const GONE_AFTER_MS = 16 * 60 * 1000

/**
 * Runs whose Worker died, or never got to write how it went. They aren't
 * started again by themselves: what they do may have happened.
 */
export async function endLost(db: JobsDeps["db"]): Promise<number> {
  const before = new Date(Date.now() - GONE_AFTER_MS)
  const errorCode = "OUTCOME_UNKNOWN"
  const lost = await timedQuery("foundation.jobs.end-lost", () =>
    db
      .update(jobRuns)
      .set({
        status: "failed",
        endedAt: new Date(),
        errorCode,
        errorText: "It stopped halfway. Nobody knows whether it happened.",
      })
      .where(and(eq(jobRuns.status, "running"), lt(jobRuns.startedAt, before)))
      .returning({
        runId: jobRuns.id,
        jobId: jobRuns.jobId,
        attempt: jobRuns.attempt,
      })
  )
  for (const run of lost) log.error("job.run.failed", { ...run, errorCode })
  return lost.length
}
