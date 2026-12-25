// What jobs run with, here and in src/server.ts. Void bundles queues/ and
// crons/ on their own when it deploys (ADR 0011).
import { env } from "cloudflare:workers"
import { db } from "void/db"
import { env as secrets } from "void/env"
import type { RunnerDeps } from "#/modules/foundation"
import { aiAccess } from "#/server/ai"
import { JOBS } from "#/server/jobs"
import { pushSender } from "#/server/push"

export const jobsDeps: RunnerDeps = {
  db,
  jobs: JOBS,
  // Read at each push: while the Worker starts there are no secrets yet.
  push: (...push) => pushSender(secrets.VAPID_PRIVATE_KEY)(...push),
  ai: aiAccess(() => secrets.OPENROUTER_API_KEY),
  async send(message, delaySeconds) {
    if (!env.QUEUE_JOBS) throw new Error("no queue: see void.config.ts")
    await env.QUEUE_JOBS.send(message, { delaySeconds })
  },
}
