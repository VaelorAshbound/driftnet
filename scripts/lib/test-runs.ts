import { jobRuns } from "../../src/modules/foundation/schema.ts"
import type { addSession } from "./test-session.ts"

/** A run that failed, of the job every night has: it works when it is tried
 *  again (e2e/jobs.spec.ts). */
export async function addFailedRun(db: Parameters<typeof addSession>[0]) {
  const at = new Date(Date.now() - 60_000)
  await db.insert(jobRuns).values({
    jobId: "foundation.clean-up",
    idempotencyKey: "one that failed",
    payloadHash: "",
    payload: {},
    status: "failed",
    attempt: 3,
    createdAt: at,
    startedAt: at,
    endedAt: at,
    errorCode: "TIMEOUT",
    errorText: "The database didn’t answer in time.",
  })
}
