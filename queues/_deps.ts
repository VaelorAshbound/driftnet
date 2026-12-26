// What jobs run with, here and in src/server.ts. Void bundles queues/ and
// crons/ on their own when it deploys (ADR 0011).
import { env } from "cloudflare:workers"
import { db } from "void/db"
import { env as secrets } from "void/env"
import type { RunnerDeps } from "#/modules/foundation"
import { aiAccess } from "#/server/ai"
import { jobsOf } from "#/server/jobs"
import { pushSender } from "#/server/push"

export const jobsDeps: RunnerDeps = {
  db,
  // Secrets are read at each use: while the Worker starts there are none yet.
  jobs: jobsOf(() => secrets.LEAD_HASH_KEY),
  push: (...push) => pushSender(secrets.VAPID_PRIVATE_KEY)(...push),
  ai: aiAccess(() => secrets.OPENROUTER_API_KEY),
  async send(message, delaySeconds) {
    if (!env.QUEUE_JOBS) throw new Error("no queue: see void.config.ts")
    await env.QUEUE_JOBS.send(message, { delaySeconds })
  },
}
