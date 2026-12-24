import { defineQueue } from "void"
import { consume } from "#/server/jobs"
import { jobsDeps } from "./_deps"

// The same as in void.config.ts, which is for this machine
// (test/job-wiring.test.ts). One run at a time in each Worker: a slow one
// holds up no other, and has all 15 minutes.
export const maxBatchSize = 1
export const maxRetries = 3
export const maxConcurrency = 5
export const retryDelay = 30

export default defineQueue(async (batch) => {
  await consume(jobsDeps, batch)
})
