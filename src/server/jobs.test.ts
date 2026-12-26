import { expect, test, vi } from "vite-plus/test"
import { enqueue, type RunnerDeps } from "#/modules/foundation"
import { noAi } from "#test/support/context.ts"
import { newJobs } from "#test/support/jobs.ts"
import { captureLogs } from "#test/support/logs.ts"
import { consume, jobsOf, onTick } from "./jobs"

const JOBS = jobsOf(() => "a key for tests, long enough")

const NOW = Date.parse("2026-12-24T21:07:00Z")

/** A database that can't be reached. */
const noDatabase: RunnerDeps = {
  push: async () => ({ status: "sent", pushStatus: 201 }),
  ai: noAi,
  jobs: JOBS,
  send: async () => undefined,
  db: {
    update: () => {
      throw new Error("no connection")
    },
  } as unknown as RunnerDeps["db"],
}

test("every job has an id of its own, and one with a schedule needs nothing", () => {
  const ids = JOBS.map(({ id }) => id)
  expect(new Set(ids).size).toBe(ids.length)
  const scheduled = JOBS.filter(({ schedule }) => schedule)
  expect(scheduled.map((job) => typeof job.prepare({}))).toEqual(
    scheduled.map(() => "function")
  )
})

test("a job that gives up can be told about, and quiet hours can end", () => {
  const ids = JOBS.map(({ id }) => id)
  expect(ids).toContain("foundation.tell-job-failed")
  expect(ids).toContain("foundation.quiet-summary")
})

test("the hourly look starts the clean-up, and the queue's message runs it", async () => {
  const jobs = await newJobs(...JOBS)
  const logs = captureLogs()
  await onTick(jobs, NOW)
  logs.expectLogged("job.schedule.ticked", {
    entryPoint: "cron",
    requestId: expect.any(String),
    started: 2,
  })
  const ack = vi.fn<() => void>()
  const body = jobs.queue[0]?.message
  await consume(jobs, { messages: [{ body, ack }] })
  expect(ack).toHaveBeenCalledTimes(1)
  expect(await jobs.row(body?.runId)).toMatchObject({
    jobId: "foundation.clean-up",
    status: "done",
  })
})

test("old leads are forgotten every night, with the key it is given", async () => {
  const jobs = await newJobs(...JOBS)
  const logs = captureLogs()
  await onTick(jobs, NOW)
  for (const { message: body } of jobs.queue.splice(0)) {
    await consume(jobs, { messages: [{ body, ack: () => undefined }] })
  }
  logs.expectLogged("leads.forget.finished", { new: 0, dismissed: 0 })
  expect(
    await jobs.execute("select job_id, status from job_runs order by job_id")
  ).toMatchObject({
    rows: [
      { job_id: "foundation.clean-up", status: "done" },
      { job_id: "leads.forget", status: "done" },
    ],
  })
})

test("a failed job is written down, and its message is done with", async () => {
  const jobs = await newJobs()
  const [gone] = JOBS
  if (!gone) throw new Error("no jobs")
  await enqueue(
    jobs,
    { ...gone, payload: undefined as never },
    {},
    { idempotencyKey: "x" }
  )
  const ack = vi.fn<() => void>()
  await consume(jobs, {
    messages: [{ body: jobs.queue[0]?.message, ack }],
  })
  expect((await jobs.row()).status).toBe("failed")
  expect(ack).toHaveBeenCalledTimes(1)
})

test("when the database can't be asked, it says so and the queue tries again", async () => {
  const logs = captureLogs()
  const ack = vi.fn<() => void>()
  const body = { runId: "019b5222-0000-7000-8000-000000000000", attempt: 1 }
  await expect(
    consume(noDatabase, { messages: [{ body, ack }] })
  ).rejects.toThrow("foundation.jobs.start failed")
  expect(ack).not.toHaveBeenCalled()
  logs.expectLogged("job.message.failed", { entryPoint: "queue" })
})

test("a run whose Worker died is logged under its own id", async () => {
  const jobs = await newJobs(...JOBS)
  await onTick(jobs, NOW)
  const { id } = await jobs.row(jobs.queue[0]?.message.runId)
  await jobs.execute(
    "update job_runs set status = 'running', started_at = now() - interval '20 minutes'"
  )
  const logs = captureLogs()
  await onTick(jobs, NOW)
  logs.expectLogged("job.run.failed", {
    runId: id,
    errorCode: "OUTCOME_UNKNOWN",
  })
})

test("an hourly look that fails says so, and fails", async () => {
  const logs = captureLogs()
  await expect(onTick(noDatabase, NOW)).rejects.toThrow(
    "foundation.jobs.end-lost failed"
  )
  logs.expectLogged("job.schedule.failed", { entryPoint: "cron" })
})
