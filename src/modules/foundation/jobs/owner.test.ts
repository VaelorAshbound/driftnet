import { call } from "@orpc/server"
import { afterEach, describe, expect, test, vi } from "vite-plus/test"
import { z } from "zod"
import { newId } from "#/lib/ids.ts"
import { callOf } from "#test/support/context.ts"
import { newJobs } from "#test/support/jobs.ts"
import { captureLogs } from "#test/support/logs.ts"
import type { RpcContext } from "../api/access.ts"
import { foundationRouter } from "../api/router.ts"
import type { OwnerSession } from "../contract.ts"
import { jobRuns } from "../schema.ts"
import { defineJob } from "./define.ts"
import { runMessage } from "./run.ts"

const { jobs: procedures } = foundationRouter
const NOW = new Date("2026-12-24T21:07:00Z")
const minutesAgo = (minutes: number) =>
  new Date(NOW.getTime() - minutes * 60_000)

const look = defineJob({
  id: "radar.look",
  title: "Look around",
  payload: z.object({}),
  maxAttempts: 5,
  timeoutSeconds: 10,
  schedule: { every: "day", hour: 3 },
  run: async () => ({ status: "done", summary: "Nothing new." }),
})
const send = defineJob({
  id: "outreach.send",
  title: "Send",
  payload: z.object({}),
  maxAttempts: 1,
  timeoutSeconds: 10,
  run: async () => ({ status: "done" }),
})

type NewRun = Partial<typeof jobRuns.$inferInsert>
const FAILED: NewRun = {
  status: "failed",
  attempt: 5,
  endedAt: minutesAgo(1),
  errorCode: "TIMEOUT",
  errorText: "No answer",
}

/** These runs, newest first, and the owner signed in. */
async function owned(...runs: NewRun[]) {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW })
  const jobs = await newJobs(look, send)
  const rows =
    runs.length === 0
      ? []
      : await jobs.db
          .insert(jobRuns)
          .values(
            runs.map((run, index) => ({
              jobId: "radar.look",
              idempotencyKey: `run ${index}`,
              payloadHash: "",
              payload: {},
              createdAt: minutesAgo(index),
              ...run,
            }))
          )
          .returning({ id: jobRuns.id })
  const session: OwnerSession = {
    ownerId: newId(),
    sessionId: newId(),
    method: "passkey",
    expiresAt: NOW,
  }
  const context: RpcContext = callOf({
    db: jobs.db,
    jobs,
    readSession: async () => ({ session, cookies: [] }),
  })
  const ids = rows.map(({ id }) => id as ReturnType<typeof newId<"JobRun">>)
  return { ...jobs, ids, runId: ids[0] ?? newId<"JobRun">(), as: { context } }
}

afterEach(() => void vi.useRealTimers())

describe("the list of runs", () => {
  test("says what each run is, in the job's words, and not what it was given", async () => {
    const { as, runId } = await owned({ ...FAILED, payload: { leadId: "x" } })
    const { items } = await call(procedures.list, {}, as)
    expect(items).toEqual([
      {
        runId,
        jobId: "radar.look",
        title: "Look around",
        status: "failed",
        attempt: 5,
        maxAttempts: 5,
        createdAt: NOW,
        dueAt: expect.any(Date),
        startedAt: null,
        endedAt: minutesAgo(1),
        summary: null,
        errorCode: "TIMEOUT",
        errorText: "No answer",
        isDismissed: false,
      },
    ])
  })

  test("comes newest first, page by page, with none twice at one moment", async () => {
    const at = { createdAt: NOW }
    const { as, ids } = await owned(at, at, at, {}, {})
    const seen: string[] = []
    let cursor: string | null | undefined
    do {
      const page = await call(
        procedures.list,
        { limit: 2, ...(cursor && { cursor }) },
        as
      )
      seen.push(...page.items.map((run) => run.runId))
      cursor = page.nextCursor
    } while (cursor)
    const together = ids.slice(0, 3).toSorted().toReversed()
    expect(seen).toEqual([...together, ...ids.slice(3)])
  })

  test("can be only what needs you, what isn't finished, or one job's", async () => {
    const { as, ids } = await owned(
      FAILED,
      { ...FAILED, dismissedAt: NOW },
      { status: "running", startedAt: NOW },
      { status: "queued", jobId: "outreach.send" },
      { status: "done" }
    )
    const idsOf = async (input: object) =>
      (await call(procedures.list, input, as)).items.map((run) => run.runId)
    expect(await idsOf({ only: "needs-you" })).toEqual([ids[0]])
    expect(await idsOf({ only: "unfinished" })).toEqual([ids[2], ids[3]])
    expect(await idsOf({ jobId: "outreach.send" })).toEqual([ids[3]])
    expect(await idsOf({})).toHaveLength(5)
  })

  test("a run whose Worker died has failed by the time you look", async () => {
    const { as } = await owned({
      status: "running",
      attempt: 1,
      startedAt: minutesAgo(17),
    })
    const { items } = await call(procedures.list, {}, as)
    expect(items[0]).toMatchObject({
      status: "failed",
      errorCode: "OUTCOME_UNKNOWN",
    })
  })

  test("also on the page of that run", async () => {
    const { as, runId } = await owned({
      status: "running",
      attempt: 1,
      startedAt: minutesAgo(17),
    })
    expect(await call(procedures.get, { runId }, as)).toMatchObject({
      status: "failed",
    })
  })

  test("ends after 14 days, but for the latest and what needs you", async () => {
    const old = { createdAt: minutesAgo(15 * 24 * 60) }
    const { as, ids } = await owned(
      {},
      { ...old, status: "done" },
      { ...old, ...FAILED },
      { ...old, ...FAILED, dismissedAt: NOW },
      { ...old, jobId: "outreach.send" }
    )
    const { items } = await call(procedures.list, {}, as)
    expect(new Set(items.map((run) => run.runId))).toEqual(
      new Set([ids[0], ids[2], ids[4]])
    )
  })

  test("a job that was taken out keeps its runs", async () => {
    const { as } = await owned({ jobId: "radar.old", attempt: 2 })
    const { items } = await call(procedures.list, {}, as)
    expect(items[0]).toMatchObject({ title: "radar.old", maxAttempts: 2 })
  })
})

test("the overview counts, and says when a job runs next", async () => {
  const { as } = await owned(
    FAILED,
    { ...FAILED, dismissedAt: NOW },
    { status: "running", startedAt: NOW, dueAt: NOW },
    { dueAt: new Date("2026-12-25T01:00:00Z") }
  )
  expect(await call(procedures.overview, undefined, as)).toEqual({
    needsYou: 1,
    unfinished: 2,
    quietForMs: 0,
    jobs: [
      {
        jobId: "radar.look",
        title: "Look around",
        schedule: { every: "day", nextAt: new Date("2026-12-25T03:00:00Z") },
      },
      { jobId: "outreach.send", title: "Send", schedule: null },
    ],
  })
})

test.each([
  ["a run that waits is due", "2026-12-25T01:00:00Z", 233],
  ["the next one of the clock has started", "2026-12-25T09:00:00Z", 363],
])("nothing moves until %s", async (_, dueAt, minutes) => {
  const { as } = await owned(FAILED, { attempt: 1, dueAt: new Date(dueAt) })
  const { quietForMs } = await call(procedures.overview, undefined, as)
  expect(quietForMs).toBe(minutes * 60_000)
})

describe("one run", () => {
  test("can be read", async () => {
    const { as, runId } = await owned(FAILED)
    expect(await call(procedures.get, { runId }, as)).toMatchObject({ runId })
  })

  test.each(["get", "retry", "dismiss"] as const)(
    "%s: one that doesn't exist is NOT_FOUND",
    async (name) => {
      const { as, runId } = await owned()
      const asked = { runId, isDismissed: true }
      await expect(call(procedures[name], asked, as)).rejects.toMatchObject({
        code: "NOT_FOUND",
      })
    }
  )

  test.each(["retry", "dismiss"] as const)(
    "%s: one that hasn't failed is a CONFLICT, and stays as it is",
    async (name) => {
      const { as, runId, queue, row } = await owned({ status: "done" })
      const asked = { runId, isDismissed: true }
      await expect(call(procedures[name], asked, as)).rejects.toMatchObject({
        code: "CONFLICT",
      })
      expect(await row()).toMatchObject({ status: "done", dismissedAt: null })
      expect(queue).toEqual([])
    }
  )
})

test("a failed run starts again, from its first attempt, and can be done", async () => {
  const jobs = await owned({ ...FAILED, dismissedAt: NOW })
  const { as, runId, queue, row } = jobs
  const logs = captureLogs()
  expect(await call(procedures.retry, { runId }, as)).toMatchObject({
    status: "queued",
    attempt: 0,
    errorCode: null,
    errorText: null,
    endedAt: null,
    isDismissed: false,
  })
  logs.expectLogged("job.run.retried", { jobId: "radar.look", runId })
  expect(queue).toEqual([{ message: { runId, attempt: 1 }, delaySeconds: 0 }])
  await runMessage(jobs, queue[0]?.message)
  expect(await row()).toMatchObject({
    status: "done",
    summary: "Nothing new.",
  })
})

test("a failed run can be dismissed, and that taken back", async () => {
  const { as, runId } = await owned(FAILED)
  const dismiss = (isDismissed: boolean) =>
    call(procedures.dismiss, { runId, isDismissed }, as)
  const count = async () =>
    (await call(procedures.overview, undefined, as)).needsYou
  expect((await dismiss(true)).isDismissed).toBe(true)
  expect(await count()).toBe(0)
  expect((await dismiss(false)).isDismissed).toBe(false)
  expect(await count()).toBe(1)
})
