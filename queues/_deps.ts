// What jobs run with, here and in src/server.ts. Void bundles queues/ and
// crons/ on their own when it deploys (ADR 0011).
import { env } from "cloudflare:workers"
import { db } from "void/db"
import type { JobsDeps } from "#/modules/foundation"
import { JOBS } from "#/server/jobs"

export const jobsDeps: JobsDeps = {
  db,
  jobs: JOBS,
  async send(message, delaySeconds) {
    if (!env.QUEUE_JOBS) throw new Error("no queue: see void.config.ts")
    await env.QUEUE_JOBS.send(message, { delaySeconds })
  },
}
