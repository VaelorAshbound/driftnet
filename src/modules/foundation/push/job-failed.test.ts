import { eq } from "drizzle-orm"
import { describe, expect, test } from "vite-plus/test"
import { z } from "zod"
import { captureLogs } from "#test/support/logs.ts"
import { newPush } from "#test/support/push.ts"
import { defineJob } from "../jobs/define.ts"
import { enqueue } from "../jobs/enqueue.ts"
import { dismissRun, retryRun } from "../jobs/owner.ts"
import { endLost, runMessage } from "../jobs/run.ts"
import { tick } from "../jobs/tick.ts"
import { jobRuns } from "../schema.ts"
import { tellJobFailed } from "./job-failed.ts"

const audit = defineJob({
  id: "audit.look",
  title: "Look at a site",
  payload: z.object({}),
  maxAttempts: 1,
  timeoutSeconds: 10,
  run: () => Promise.reject(new Error("No answer from jane@example.com")),
})

/** A run of it that has just failed; what tells about it waits. */
async function failedRun(...devices: Parameters<typeof newPush>[0]) {
  const push = await newPush(devices, audit, tellJobFailed)
  const logs = captureLogs()
  const asked = await enqueue(push, audit, {}, { idempotencyKey: "a" })
  if (!asked.ok) throw new Error("expected a run")
  await runMessage(push, push.queue[0]?.message)
  const next = (nth: number) => runMessage(push, push.queue[nth]?.message)
  return { ...push, runId: asked.runId, next, logs }
}
const told = async ({ db }: Pick<Awaited<ReturnType<typeof newPush>>, "db">) =>
  db.select().from(jobRuns).where(eq(jobRuns.jobId, tellJobFailed.id))

describe("a job that gave up", () => {
  test("is told, and the tap opens its page", async () => {
    const push = await failedRun("sent")
    expect(push.pushed).toEqual([])
    await push.next(1)
    expect(push.said()).toMatchObject([
      {
        title: "A job failed",
        body: "Look at a site. Tap to see what happened.",
        url: `/more/jobs/${push.runId}`,
      },
    ])
    push.logs.expectLogged("push.notification.sent", { kind: "job-failed" })
  })

  test("the same job again within the hour is told once", async () => {
    const push = await failedRun("sent")
    await push.next(1)
    await enqueue(push, audit, {}, { idempotencyKey: "b" })
    await push.next(2)
    await push.next(3)
    expect(push.pushed).toHaveLength(1)
    expect((await told(push)).map(({ summary }) => summary)).toEqual([
      "sent",
      "duplicate",
    ])
  })

  test.each([
    [
      "seen already",
      (push: Awaited<ReturnType<typeof failedRun>>) =>
        dismissRun(push, push.runId, true),
    ],
    [
      "started again already",
      (push: Awaited<ReturnType<typeof failedRun>>) =>
        retryRun(push, push.runId),
    ],
  ])("%s: not told any more", async (_, happens) => {
    const push = await failedRun("sent")
    await happens(push)
    await push.next(1)
    expect(push.pushed).toEqual([])
    expect(await told(push)).toMatchObject([{ status: "skipped" }])
  })

  test("that telling fails isn't told", async () => {
    const push = await failedRun("no-answer")
    for (let nth = 1; nth <= tellJobFailed.maxAttempts; nth += 1)
      await push.next(nth)
    expect(await told(push)).toMatchObject([{ status: "failed" }])
    await tick(push, new Date())
    expect(await told(push)).toHaveLength(1)
  })

  test("that couldn't be asked for is caught up on within the hour", async () => {
    const push = await failedRun("sent")
    await push.db.delete(jobRuns).where(eq(jobRuns.jobId, tellJobFailed.id))
    await tick(push, new Date())
    expect(await told(push)).toHaveLength(1)
    await tick(push, new Date())
    expect(await told(push)).toHaveLength(1)
    // Old news isn't told.
    await push.db.delete(jobRuns).where(eq(jobRuns.jobId, tellJobFailed.id))
    await tick(push, new Date(Date.now() + 4 * 60 * 60_000))
    expect(await told(push)).toEqual([])
  })

  test("of a Worker that died is told as well", async () => {
    const push = await newPush(["sent"], audit, tellJobFailed)
    captureLogs()
    await push.db.insert(jobRuns).values({
      jobId: audit.id,
      idempotencyKey: "a",
      payloadHash: "",
      status: "running",
      startedAt: new Date(Date.now() - 20 * 60_000),
    })
    await endLost(push.db)
    await tick(push, new Date())
    expect(await told(push)).toHaveLength(1)
  })

  test("no database to ask: the run has ended all the same", async () => {
    const push = await newPush(["sent"], audit, tellJobFailed)
    const logs = captureLogs()
    await enqueue(push, audit, {}, { idempotencyKey: "a" })
    const db = new Proxy(push.db, {
      get(target, name) {
        if (name === "insert") throw new Error("connection lost")
        return Reflect.get(target, name) as unknown
      },
    })
    await runMessage({ ...push, db }, push.queue[0]?.message)
    expect(await push.row()).toMatchObject({ status: "failed" })
    logs.expectLogged("push.job-failed.unasked")
  })

  test("many of one job don't hide another's", async () => {
    const push = await newPush(["sent"], audit, tellJobFailed)
    captureLogs()
    const failed = (jobId: string, nth: number) => ({
      jobId,
      idempotencyKey: `${nth}`,
      payloadHash: "",
      status: "failed" as const,
      endedAt: new Date(Date.now() - nth * 1000),
    })
    await push.db
      .insert(jobRuns)
      .values([
        ...Array.from({ length: 150 }, (_, nth) => failed(audit.id, nth)),
        failed("radar.look", 200),
      ])
    await tick(push, new Date())
    const titles = (await told(push)).map(
      ({ payload }) => (payload as { title: string }).title
    )
    expect(titles.toSorted()).toEqual(["Look at a site", "radar.look"])
  })

  test("one you have seen doesn't hide one you haven't", async () => {
    const push = await newPush(["sent"], audit, tellJobFailed)
    captureLogs()
    const row = (nth: number) => ({
      jobId: audit.id,
      idempotencyKey: `${nth}`,
      payloadHash: "",
      status: "failed" as const,
      endedAt: new Date(Date.now() - nth * 60_000),
    })
    const [unseen] = await push.db
      .insert(jobRuns)
      .values([row(30), { ...row(10), dismissedAt: new Date() }])
      .returning()
    await tick(push, new Date())
    expect(await told(push)).toMatchObject([{ payload: { runId: unseen?.id } }])
  })

  test("one that was taken out is told by its id", async () => {
    const push = await newPush(["sent"], audit, tellJobFailed)
    captureLogs()
    await enqueue(push, audit, {}, { idempotencyKey: "a" })
    const jobs = [tellJobFailed]
    await runMessage({ ...push, jobs }, push.queue[0]?.message)
    await runMessage({ ...push, jobs }, push.queue[1]?.message)
    expect(push.said()[0]?.body).toBe("audit.look. Tap to see what happened.")
  })
})
