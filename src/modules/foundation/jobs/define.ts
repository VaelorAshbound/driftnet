// Work that runs in the background (SPEC-foundation C3, ADR 0011).
import type { z } from "zod"
import type { Id } from "#/lib/ids.ts"
import type { AiAccess } from "../ai-spend/define.ts"
import type { AuthDatabase } from "../auth/adapter.ts"
import type { Json } from "../idempotency/claim.ts"
import type { ModuleId } from "../personal-data.ts"
import type { PushSender } from "../push/send.ts"
import { fits, type Schedule } from "./schedule.ts"

export const MAX_DELAY_SECONDS = 12 * 60 * 60

export type JobRunId = Id<"JobRun">

export type JobOutcome =
  | { status: "done"; summary?: string }
  /** Nothing to do, which isn't an error. */
  | { status: "skipped"; reason: string }
  | { status: "retry"; afterSeconds: number; reason: string }

export type JobContext = {
  runId: JobRunId
  /** From 1. */
  attempt: number
  isLastAttempt: boolean
  idempotencyKey: string
  db: AuthDatabase
  /** Aborted when its time is up: hand it to every fetch. */
  signal: AbortSignal
}

/** For asking for another job, telling the owner something, and asking a
 *  model (runAi). */
export type JobTools = Pick<RunnerDeps, "send" | "push" | "ai">

/** What the runner needs of a job, whatever it is given to work on. */
export type Job = {
  id: `${ModuleId}.${string}`
  /** What the owner reads: "Clean up". */
  title: string
  maxAttempts: number
  timeoutSeconds: number
  schedule?: Schedule
  /** Undefined when this isn't what the job works on. */
  prepare: (
    payload: unknown
  ) =>
    | ((context: JobContext, tools: JobTools) => Promise<JobOutcome>)
    | undefined
}

export type JobDefinition<P extends Json> = Job & { payload: z.ZodType<P> }

/** A consumer may take 15 minutes: enough is left to write down the end. */
const MAX_TIMEOUT_SECONDS = 600
const MAX_ATTEMPTS = 10

/**
 * `run` may be called twice for the same run (a message can come twice, an
 * attempt can fail after its work was done): it must be safe to repeat.
 * The payload is ids, never personal data. A job with a schedule gets `{}`.
 */
export function defineJob<P extends Json>({
  run,
  ...job
}: Omit<JobDefinition<P>, "prepare"> & {
  run: (payload: P, context: JobContext, tools: JobTools) => Promise<JobOutcome>
}): JobDefinition<P> {
  if (job.maxAttempts < 1 || job.maxAttempts > MAX_ATTEMPTS)
    throw new RangeError(`${job.id}: 1 to ${MAX_ATTEMPTS} attempts`)
  if (job.timeoutSeconds < 1 || job.timeoutSeconds > MAX_TIMEOUT_SECONDS)
    throw new RangeError(`${job.id}: 1 to ${MAX_TIMEOUT_SECONDS} seconds`)
  if (job.schedule && !fits(job.schedule))
    throw new RangeError(`${job.id}: no such day or hour in every month`)
  return {
    ...job,
    prepare(payload) {
      const { success, data } = job.payload.safeParse(payload)
      return success ? (context, tools) => run(data, context, tools) : undefined
    },
  }
}

/** In the queue. The run itself is a row: a message only says that this
 *  attempt of it may start, so one that comes twice starts nothing. */
export type JobMessage = { runId: JobRunId; attempt: number }

/** What running jobs takes (src/server/jobs.ts; tests bring their own). */
export type JobsDeps = {
  db: AuthDatabase
  jobs: readonly Job[]
  send: (message: JobMessage, delaySeconds: number) => Promise<void>
}

export type RunnerDeps = JobsDeps & { push: PushSender; ai: AiAccess }
