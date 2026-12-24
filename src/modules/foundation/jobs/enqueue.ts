import { and, eq } from "void/db"
import { hashOf, type Json } from "../idempotency/claim.ts"
import { timedQuery } from "../db.ts"
import { log } from "../log.ts"
import { jobRuns } from "../schema.ts"
import type {
  Job,
  JobDefinition,
  JobMessage,
  JobRunId,
  JobsDeps,
} from "./define.ts"

/** Tells the queue. When that fails, the hourly look (tick.ts) does it. */
export async function announce(
  { send }: Pick<JobsDeps, "send">,
  message: JobMessage,
  delaySeconds = 0
) {
  try {
    await send(message, delaySeconds)
  } catch (error) {
    log.warn("job.message.unsent", { runId: message.runId, error })
  }
}

export type Enqueued =
  | { ok: true; runId: JobRunId; isDuplicate: boolean }
  /** The same key, but something else to work on: a bug in the caller. */
  | { ok: false; reason: "IDEMPOTENCY_KEY_REUSED" }

type Options = {
  /** From the intent: "audit:v1:lead:<leadId>:<auditVersion>". */
  idempotencyKey: string
  delaySeconds?: number
}

/** Asks for a job to run. However often the same key asks, it runs once: for
 *  62 days (clean-up.ts), so what may never happen twice needs a note of its
 *  own. */
export const enqueue = <P extends Json>(
  deps: Pick<JobsDeps, "db" | "send">,
  job: JobDefinition<P>,
  payload: P,
  options: Options
) => enqueueAny(deps, job, payload, options)

/** The same for a job of which only the runner's part is known. */
export async function enqueueAny(
  { db, send }: Pick<JobsDeps, "db" | "send">,
  job: Job,
  payload: Json,
  { idempotencyKey, delaySeconds = 0 }: Options
): Promise<Enqueued> {
  const payloadHash = await hashOf(payload)
  const dueAt = new Date(Date.now() + delaySeconds * 1000)
  const [made] = await timedQuery("foundation.jobs.enqueue", () =>
    db
      .insert(jobRuns)
      .values({ jobId: job.id, idempotencyKey, payloadHash, payload, dueAt })
      .onConflictDoNothing()
      .returning({ id: jobRuns.id })
  )
  if (made) {
    const runId = made.id as JobRunId
    await announce({ send }, { runId, attempt: 1 }, delaySeconds)
    return { ok: true, runId, isDuplicate: false }
  }
  const [earlier] = await timedQuery("foundation.jobs.enqueued", () =>
    db
      .select({ id: jobRuns.id, payloadHash: jobRuns.payloadHash })
      .from(jobRuns)
      .where(
        and(
          eq(jobRuns.jobId, job.id),
          eq(jobRuns.idempotencyKey, idempotencyKey)
        )
      )
  )
  if (!earlier) throw new Error(`${job.id}: its run went away just now`)
  if (earlier.payloadHash !== payloadHash) {
    log.warn("job.run.key-reused", { jobId: job.id })
    return { ok: false, reason: "IDEMPOTENCY_KEY_REUSED" }
  }
  return { ok: true, runId: earlier.id as JobRunId, isDuplicate: true }
}
