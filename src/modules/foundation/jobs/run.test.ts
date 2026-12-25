import { afterEach, describe, expect, test, vi } from "vite-plus/test"
import { z } from "zod"
import { newId } from "#/lib/ids.ts"
import { newJobs } from "#test/support/jobs.ts"
import { captureLogs } from "#test/support/logs.ts"
import { jobRuns } from "../schema.ts"
import { defineJob, type JobContext, type JobOutcome } from "./define.ts"
import { enqueue } from "./enqueue.ts"
import { retryRun } from "./owner.ts"
import { backoffSeconds, endLost, runMessage } from "./run.ts"

type Work = (
  payload: { leadId: string },
  context: JobContext
) => Promise<JobOutcome>

const jobOf = (run: Work, more: { maxAttempts?: number } = {}) =>
  defineJob({
    id: "audit.look",
    title: "Look",
    payload: z.object({ leadId: z.string() }),
    maxAttempts: 3,
    timeoutSeconds: 60,
    ...more,
    run,
  })

const lead = { leadId: "lead-1" }
const key = { idempotencyKey: "look:v1:lead-1" }
const done: Work = async () => ({ status: "done" })

/** The job asked for, once, and nothing delivered yet. */
async function asked(run: Work, more?: { maxAttempts?: number }) {
  const job = jobOf(run, more)
  const jobs = await newJobs(job)
  const made = await enqueue(jobs, job, lead, key)
  if (!made.ok) throw new Error("expected a run")
  /** The next message, as the queue brings it. */
  const deliver = () => runMessage(jobs, jobs.queue.shift()?.message)
  return { ...jobs, job, runId: made.runId, deliver }
}

afterEach(() => void vi.useRealTimers())

describe("asking for a job", () => {
  test("makes a run and tells the queue", async () => {
    const { row, queue, runId } = await asked(done)
    expect(await row()).toMatchObject({
      id: runId,
      jobId: "audit.look",
      status: "queued",
      attempt: 0,
      payload: lead,
    })
    expect(queue).toEqual([{ message: { runId, attempt: 1 }, delaySeconds: 0 }])
  })

  test("asked again with the same key, there is still one run", async () => {
    const { runId, job, queue, row, ...deps } = await asked(done)
    expect(await enqueue(deps, job, lead, key)).toEqual({
      ok: true,
      runId,
      isDuplicate: true,
    })
    expect((await row()).id).toBe(runId)
    expect(queue).toHaveLength(1)
  })

  test("the same key for something else is refused", async () => {
    const { job, row, ...deps } = await asked(done)
    const logs = captureLogs()
    const other = { leadId: "lead-2" }
    expect(await enqueue(deps, job, other, key)).toEqual({
      ok: false,
      reason: "IDEMPOTENCY_KEY_REUSED",
    })
    expect((await row()).payload).toEqual(lead)
    logs.expectLogged("job.run.key-reused", { jobId: "audit.look" })
  })

  test("a queue that can't be reached doesn't lose it", async () => {
    const job = jobOf(done)
    const { db, row } = await newJobs(job)
    const logs = captureLogs()
    const send = async () => {
      throw new Error("no queue")
    }
    expect(await enqueue({ db, send }, job, lead, key)).toMatchObject({
      ok: true,
    })
    expect((await row()).status).toBe("queued")
    logs.expectLogged("job.message.unsent")
  })

  test("later means later", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-24T12:00Z") })
    const job = jobOf(done)
    const { row, queue, ...deps } = await newJobs(job)
    await enqueue(deps, job, lead, { ...key, delaySeconds: 90 })
    expect(queue[0]?.delaySeconds).toBe(90)
    expect((await row()).dueAt).toEqual(new Date("2026-12-24T12:01:30Z"))
  })
})

describe("a run", () => {
  test("gets what it was asked for, and its end is written down", async () => {
    const seen: unknown[] = []
    const { deliver, row, runId } = await asked(async (payload, context) => {
      const { db, signal, ...rest } = context
      seen.push(payload, rest, signal.aborted, typeof db)
      return { status: "done", summary: "12 pages, for me@example.com" }
    })
    const logs = captureLogs()
    await deliver()
    expect(seen).toEqual([
      lead,
      { runId, attempt: 1, isLastAttempt: false, ...key },
      false,
      "object",
    ])
    const run = await row()
    expect(run).toMatchObject({
      status: "done",
      attempt: 1,
      summary: "12 pages, for [email]",
      payload: null,
    })
    expect(run.endedAt).toBeInstanceOf(Date)
    const about = { jobId: "audit.look", attempt: 1, runId }
    logs.expectLogged("job.run.started", { ...about, entryPoint: "queue" })
    logs.expectLogged("job.run.finished", {
      ...about,
      outcome: "done",
      durationMs: expect.any(Number),
    })
  })

  test("a message that comes twice starts it once", async () => {
    const work = vi.fn<Work>(done)
    const { deliver, queue } = await asked(work)
    queue.push(...queue)
    const logs = captureLogs()
    await deliver()
    await deliver()
    expect(work).toHaveBeenCalledTimes(1)
    logs.expectLogged("job.message.ignored", { attempt: 1 })
  })

  test("with nothing to do it is skipped, with the reason", async () => {
    const { deliver, row } = await asked(async () => ({
      status: "skipped",
      reason: "The lead is gone.",
    }))
    await deliver()
    expect(await row()).toMatchObject({
      status: "skipped",
      summary: "The lead is gone.",
      payload: null,
    })
  })

  test("may ask to be tried again later", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-24T12:00Z") })
    let tries = 0
    const { deliver, row, queue, runId } = await asked(async () =>
      ++tries === 1
        ? { status: "retry", afterSeconds: 300, reason: "They are busy." }
        : { status: "done" }
    )
    const logs = captureLogs()
    await deliver()
    expect(await row()).toMatchObject({
      status: "queued",
      attempt: 1,
      errorText: "They are busy.",
      errorCode: null,
      dueAt: new Date("2026-12-24T12:05Z"),
      endedAt: null,
    })
    expect(queue).toEqual([
      { message: { runId, attempt: 2 }, delaySeconds: 300 },
    ])
    logs.expectLogged("job.run.retrying", { afterSeconds: 300, attempt: 1 })
    await deliver()
    expect(await row()).toMatchObject({
      status: "done",
      attempt: 2,
      errorText: null,
    })
  })

  test.each([
    [0, 1],
    [1.2, 2],
    [1_000_000, 12 * 60 * 60],
  ])("asked for %s seconds, it waits %s", async (afterSeconds, waits) => {
    const { deliver, queue } = await asked(async () => ({
      status: "retry",
      afterSeconds,
      reason: "Not yet.",
    }))
    await deliver()
    expect(queue[0]?.delaySeconds).toBe(waits)
  })

  test("that still wants to wait at its last attempt has failed", async () => {
    const { deliver, row, queue } = await asked(
      async () => ({ status: "retry", afterSeconds: 5, reason: "Busy." }),
      { maxAttempts: 1 }
    )
    await deliver()
    expect(await row()).toMatchObject({
      status: "failed",
      errorCode: "GAVE_UP",
      errorText: "Busy.",
    })
    expect(queue).toEqual([])
  })
})

describe("a job that throws", () => {
  const broken: Work = async () => {
    throw Object.assign(new Error('No answer for jane@example.com: "secret"'), {
      code: "ECONNRESET",
    })
  }

  test("is tried again, then has failed, and says why without data", async () => {
    const { deliver, row, queue, runId } = await asked(broken)
    const logs = captureLogs()
    await deliver()
    expect(queue).toEqual([
      { message: { runId, attempt: 2 }, delaySeconds: 30 },
    ])
    await deliver()
    expect(queue[0]?.delaySeconds).toBe(120)
    expect((await row()).status).toBe("queued")
    await deliver()
    const run = await row()
    expect(run).toMatchObject({
      status: "failed",
      attempt: 3,
      errorCode: "ECONNRESET",
      errorText: "No answer for [email]:",
      // The owner may try it again.
      payload: lead,
    })
    expect(run.endedAt).toBeInstanceOf(Date)
    expect(queue).toEqual([])
    logs.expectLogged("job.run.failed", {
      jobId: "audit.look",
      runId,
      attempt: 3,
      errorCode: "ECONNRESET",
      durationMs: expect.any(Number),
    })
  })

  test("without a code is named by its kind", async () => {
    const { deliver, row } = await asked(async () => {
      throw new TypeError("x is not a function")
    })
    await deliver()
    expect((await row()).errorCode).toBe("TypeError")
  })

  test("knows which attempt is its last", async () => {
    const last: boolean[] = []
    const { deliver } = await asked(
      async (_, { isLastAttempt }) => {
        last.push(isLastAttempt)
        throw new Error("no")
      },
      { maxAttempts: 2 }
    )
    await deliver()
    await deliver()
    expect(last).toEqual([false, true])
  })

  test("waits longer each time, an hour at most", () => {
    expect([1, 2, 3, 4, 5, 10].map(backoffSeconds)).toEqual([
      30, 120, 480, 1920, 3600, 3600,
    ])
  })
})

test("a job that takes too long is stopped, and has failed that time", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
  const signals: AbortSignal[] = []
  const { deliver, row } = await asked((_, { signal }) => {
    signals.push(signal)
    return new Promise(() => undefined)
  })
  const delivered = deliver()
  await vi.waitFor(() => expect(signals).toHaveLength(1), { interval: 5 })
  vi.advanceTimersByTime(60_000)
  await delivered
  expect(signals[0]?.aborted).toBe(true)
  expect(await row()).toMatchObject({
    status: "queued",
    errorCode: "TIMEOUT",
    errorText: "It took too long.",
  })
})

describe("what can't run", () => {
  test("a payload that doesn't fit has failed at once", async () => {
    const work = vi.fn<Work>(done)
    const { deliver, row, db } = await asked(work)
    await db.update(jobRuns).set({ payload: { lead: 1 } })
    await deliver()
    expect(await row()).toMatchObject({
      status: "failed",
      attempt: 1,
      errorCode: "BAD_PAYLOAD",
    })
    expect(work).not.toHaveBeenCalled()
  })

  test("a job that was taken out has failed at once", async () => {
    const { row, queue, ...deps } = await asked(done)
    await runMessage({ ...deps, jobs: [] }, queue[0]?.message)
    expect(await row()).toMatchObject({
      status: "failed",
      errorCode: "UNKNOWN_JOB",
    })
  })

  test.each([undefined, "x", { runId: "x", attempt: 1 }, { runId: newId() }])(
    "a message that isn't one (%j) is dropped, and logged",
    async (body) => {
      const deps = await newJobs()
      const logs = captureLogs()
      await runMessage(deps, body)
      logs.expectLogged("job.message.unreadable")
    }
  )

  test("a database that can't be asked is the queue's to try again", async () => {
    const { queue, ...deps } = await asked(done)
    const db = {
      ...deps.db,
      update: () => {
        throw new Error("no connection")
      },
    } as unknown as typeof deps.db
    await expect(
      runMessage({ ...deps, db }, queue[0]?.message)
    ).rejects.toThrow("foundation.jobs.start failed")
  })
})

describe("a run whose Worker died", () => {
  const anHourAgo = () => new Date(Date.now() - 60 * 60 * 1000)

  test("has failed, and nobody knows whether it happened", async () => {
    const { db, row, runId } = await asked(done)
    await db
      .update(jobRuns)
      .set({ status: "running", attempt: 1, startedAt: anHourAgo() })
    const logs = captureLogs()
    expect(await endLost(db)).toBe(1)
    expect(await row()).toMatchObject({
      status: "failed",
      errorCode: "OUTCOME_UNKNOWN",
      errorText: "It stopped halfway. Nobody knows whether it happened.",
      payload: lead,
    })
    logs.expectLogged("job.run.failed", { runId, errorCode: "OUTCOME_UNKNOWN" })
  })

  test("one that is still at it is left alone", async () => {
    const { db, row } = await asked(done)
    const tenMinutesAgo = new Date(Date.now() - 10 * 60 * 1000)
    await db
      .update(jobRuns)
      .set({ status: "running", attempt: 1, startedAt: tenMinutesAgo })
    expect(await endLost(db)).toBe(0)
    expect((await row()).status).toBe("running")
  })

  test("coming back after all, it changes nothing", async () => {
    const { deliver, row } = await asked(async (_, { db }) => {
      await db.update(jobRuns).set({ startedAt: anHourAgo() })
      await endLost(db)
      return { status: "done" }
    })
    const logs = captureLogs()
    await deliver()
    expect((await row()).status).toBe("failed")
    logs.expectLogged("job.run.ended-elsewhere", { attempt: 1 })
  })
})

test.each([
  [{ maxAttempts: 0 }, "1 to 10 attempts"],
  [{ maxAttempts: 11 }, "1 to 10 attempts"],
  [{ timeoutSeconds: 0 }, "1 to 600 seconds"],
  [{ timeoutSeconds: 601 }, "1 to 600 seconds"],
])("a job with %j is refused", (more, message) => {
  expect(() =>
    defineJob({
      id: "audit.look",
      title: "Look",
      payload: z.object({}),
      maxAttempts: 1,
      timeoutSeconds: 1,
      ...more,
      run: async () => ({ status: "done" }),
    })
  ).toThrow(message)
})

describe("only the attempt that is at it ends a run", () => {
  test("the first message again, while it waits for the second", async () => {
    let started = 0
    const { queue, row, db, jobs, send, push, ai } = await asked(async () => {
      started++
      return { status: "retry", afterSeconds: 60, reason: "Busy" }
    })
    const deps = { db, jobs, send, push, ai }
    const first = queue[0]?.message
    await runMessage(deps, first)
    await runMessage(deps, first)
    expect(started).toBe(1)
    expect(await row()).toMatchObject({ status: "queued", attempt: 1 })
  })

  test("one that was given up on, and comes back while another runs", async () => {
    const goOn: ((outcome: JobOutcome) => void)[] = []
    const { db, queue, row, runId, ...rest } = await asked(
      () => new Promise((resolve) => void goOn.push(resolve))
    )
    const deps = { db, ...rest }
    const logs = captureLogs()
    const old = runMessage(deps, queue[0]?.message)
    await vi.waitUntil(() => goOn.length === 1)
    await db
      .update(jobRuns)
      .set({ startedAt: new Date(Date.now() - 20 * 60_000) })
    await endLost(db)
    await retryRun(deps, runId)
    const second = runMessage(deps, { runId, attempt: 1 })
    await vi.waitUntil(() => goOn.length === 2)
    goOn[0]?.({ status: "done", summary: "The old one" })
    await old
    expect((await row()).status).toBe("running")
    logs.expectLogged("job.run.ended-elsewhere")
    goOn[1]?.({ status: "done", summary: "The new one" })
    await second
    expect(await row()).toMatchObject({
      status: "done",
      summary: "The new one",
    })
  })
})

test("when how it went can't be written down, it tries once more", async () => {
  const { db, queue, row, jobs, send, push, ai } = await asked(done)
  let failures = 1
  let updates = 0
  const shaky = new Proxy(db, {
    get(target, name) {
      // The first update starts it, the second one is its end.
      if (name === "update" && ++updates > 1 && failures-- > 0)
        throw new Error("connection lost")
      return Reflect.get(target, name) as unknown
    },
  })
  await runMessage({ db: shaky, jobs, send, push, ai }, queue[0]?.message)
  expect(updates).toBe(3)
  expect((await row()).status).toBe("done")
})

describe("what the database wouldn't take", () => {
  test("a NUL in a scraped text", async () => {
    const { deliver, row } = await asked(async () => ({
      status: "done",
      summary: "a\0b",
    }))
    await deliver()
    expect(await row()).toMatchObject({ status: "done", summary: "ab" })
  })

  test("one in an error", async () => {
    const { deliver, row } = await asked(async () => {
      throw new Error("bad page a\0b")
    })
    await deliver()
    expect(await row()).toMatchObject({
      status: "queued",
      errorText: "bad page ab",
    })
  })

  test.each([
    ["no number", Number("soon")],
    ["missing", undefined as unknown as number],
  ])(
    "a wait that is %s: as long as after an error",
    async (_, afterSeconds) => {
      const { deliver, queue, row } = await asked(async () => ({
        status: "retry",
        afterSeconds,
        reason: "Busy",
      }))
      await deliver()
      expect((await row()).status).toBe("queued")
      expect(queue[0]?.delaySeconds).toBe(30)
    }
  )
})

test("a day that not every month has is refused", () => {
  const at = (day: number, hour: number) => () =>
    defineJob({
      id: "audit.look",
      title: "Look",
      payload: z.object({}),
      maxAttempts: 1,
      timeoutSeconds: 1,
      schedule: { every: "month", day, hour },
      run: async () => ({ status: "done" }),
    })
  expect(at(31, 3)).toThrow("audit.look: no such day or hour")
  expect(at(0, 3)).toThrow("audit.look: no such day or hour")
  expect(at(1, 24)).toThrow("audit.look: no such day or hour")
  expect(at(28, 23)().id).toBe("audit.look")
})
