import { randomUUID } from "node:crypto"
import { drizzle } from "drizzle-orm/node-postgres"
import { eq } from "drizzle-orm"
import pg from "pg"
import { afterAll, beforeAll, expect, test } from "vite-plus/test"
import { noAi } from "../support/context.ts"
import { z } from "zod"
import {
  defineJob,
  enqueue,
  type JobMessage,
  type PushSender,
  runMessage,
} from "#/modules/foundation"
import { jobRuns } from "../../src/modules/foundation/schema.ts"

// DN-21 acceptance, where the races are real: many connections to one
// Postgres, as the app role. The rest is in src/modules/foundation/jobs/.
const RIVALS = 10
const pool = new pg.Pool({
  connectionString: process.env.TEST_DATABASE_URL,
  max: RIVALS,
  idleTimeoutMillis: 0,
})
const db = drizzle({ client: pool })
// A job id of this test run's own: others may run at the same time.
const jobId = `radar.test-${randomUUID()}` as const

beforeAll(async () => {
  const all = Array.from({ length: RIVALS }, () => pool.connect())
  for (const client of await Promise.all(all)) client.release()
})
afterAll(async () => {
  await db.delete(jobRuns).where(eq(jobRuns.jobId, jobId))
  await pool.end()
})

const rivals = <T>(work: () => Promise<T>) =>
  Promise.all(Array.from({ length: RIVALS }, work))

function newJob(maxAttempts = 2) {
  const queue: JobMessage[] = []
  let started = 0
  const job = defineJob({
    id: jobId,
    title: "Test",
    payload: z.object({ fail: z.boolean() }),
    maxAttempts,
    timeoutSeconds: 5,
    async run({ fail }) {
      started++
      if (fail) throw new Error("No answer for jane@example.com")
      return { status: "done" }
    },
  })
  const send = async (message: JobMessage) => void queue.push(message)
  const push: PushSender = async () => ({ status: "sent", pushStatus: 201 })
  const deps = { db, jobs: [job], send, push, ai: noAi }
  return { job, deps, queue, started: () => started }
}

test("asked for ten times at once, there is one run, and ten messages start it once", async () => {
  const { job, deps, queue, started } = newJob()
  const key = { idempotencyKey: "race" }
  const asked = await rivals(() => enqueue(deps, job, { fail: false }, key))
  expect(asked.filter((one) => one.ok && !one.isDuplicate)).toHaveLength(1)
  expect(new Set(asked.map((one) => one.ok && one.runId)).size).toBe(1)
  expect(queue).toHaveLength(1)
  await rivals(() => runMessage(deps, queue[0]))
  expect(started()).toBe(1)
})

test("a job that always throws ends failed, without the address", async () => {
  const { job, deps, queue, started } = newJob()
  const key = { idempotencyKey: "fails" }
  const asked = await enqueue(deps, job, { fail: true }, key)
  if (!asked.ok) throw new Error("expected a run")
  await runMessage(deps, queue[0])
  await runMessage(deps, queue[1])
  const [run] = await db
    .select()
    .from(jobRuns)
    .where(eq(jobRuns.id, asked.runId))
  expect(run).toMatchObject({
    status: "failed",
    attempt: 2,
    errorCode: "Error",
    errorText: "No answer for [email]",
  })
  expect(started()).toBe(2)
  expect(queue).toHaveLength(2)
})
