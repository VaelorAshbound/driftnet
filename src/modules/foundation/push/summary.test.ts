import { eq } from "drizzle-orm"
import { beforeEach, describe, expect, test, vi } from "vite-plus/test"
import { captureLogs } from "#test/support/logs.ts"
import { newPush } from "#test/support/push.ts"
import { runMessage } from "../jobs/run.ts"
import { tick } from "../jobs/tick.ts"
import { heldNotifications, jobRuns } from "../schema.ts"
import { notify, type Notification } from "./notify.ts"
import { savePreferences } from "./preferences.ts"
import { quietSummary, tagOf } from "./summary.ts"

// What was held is told in the end, whatever happens to its summary. How a
// night goes when all is well: notify.test.ts.
const drafts: Notification = {
  kind: "drafts-ready",
  title: "3 drafts are ready",
  body: "Have a look before lunch.",
  url: "/approve",
  dedupeKey: "drafts-ready:2026-12-24",
}
const at = (now: string) => void vi.setSystemTime(new Date(now))
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-24T22:30:00Z") })
  return () => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  }
})

/** One is held until 07:00. */
async function night(...devices: Parameters<typeof newPush>[0]) {
  const push = await newPush(devices, quietSummary)
  const logs = captureLogs()
  await push.quiet("22:00", "07:00")
  await notify(push, drafts)
  return {
    ...push,
    logs,
    held: () => push.db.select().from(heldNotifications),
    tick: () => tick(push, new Date()),
    /** The newest message arrives. */
    next: () => runMessage(push, push.queue.at(-1)?.message),
  }
}

describe("what is still held", () => {
  test("its summary failed for good: the hourly look asks again", async () => {
    const push = await night("no-answer")
    at("2026-12-25T07:00:30Z")
    for (let nth = 0; nth < quietSummary.maxAttempts; nth += 1)
      await push.next()
    expect(await push.row()).toMatchObject({ status: "failed" })
    expect(await push.held()).toHaveLength(1)

    push.answer(0, "sent")
    // In the hour of that end, whose key is used up.
    at("2026-12-25T07:07:00Z")
    const before = push.queue.length
    await push.tick()
    // The cron can come twice.
    await push.tick()
    expect(push.queue).toHaveLength(before + 1)
    await push.next()
    expect(push.said().at(-1)).toMatchObject({ title: drafts.title })
    expect(await push.held()).toEqual([])
    await push.tick()
    expect(push.queue).toHaveLength(before + 1)
  })

  test("while it is quiet, or about to be told: it is left alone", async () => {
    const push = await night("sent")
    await push.tick()
    at("2026-12-25T07:00:10Z")
    await push.tick()
    expect(push.queue).toHaveLength(1)
  })

  test("quiet hours were switched off: told within the hour", async () => {
    const push = await night("sent")
    await push.quiet("01:00", "02:00")
    at("2026-12-24T23:07:00Z")
    await push.tick()
    await push.next()
    expect(push.pushed).toHaveLength(1)
    // The old one finds nothing left.
    at("2026-12-25T07:00:30Z")
    await runMessage(push, push.queue[0]?.message)
    expect(push.pushed).toHaveLength(1)
  })

  test("nobody takes it for two days: it is given up on", async () => {
    const push = await night("rejected")
    await push.db
      .update(heldNotifications)
      .set({ createdAt: new Date("2026-12-24T22:30:00Z") })
    await push.db.delete(jobRuns)
    at("2026-12-26T22:07:00Z")
    await push.tick()
    expect(await push.held()).toHaveLength(1)
    await push.db.delete(jobRuns)
    at("2026-12-26T23:07:00Z")
    await push.tick()
    expect(await push.held()).toEqual([])
    expect(await push.db.select().from(jobRuns)).toEqual([])
    push.logs.expectLogged("push.notification.dropped", { held: 1 })
  })

  test("told, but the Worker died before it wrote so: it shows once", async () => {
    const push = await night("sent")
    const [row] = await push.held()
    if (!row) throw new Error("nothing is held")
    at("2026-12-25T07:00:30Z")
    await push.next()
    await push.db.insert(heldNotifications).values(row)
    at("2026-12-25T07:07:00Z")
    await push.tick()
    await push.next()
    const tag = await tagOf([drafts.dedupeKey])
    expect(push.said()).toMatchObject([{ tag }, { tag }])
  })

  test("muted since: it goes without a word", async () => {
    const push = await night("sent")
    await savePreferences(push.db, {
      mutedKinds: ["drafts-ready"],
      expectedVersion: 0,
    })
    at("2026-12-25T07:00:30Z")
    await push.next()
    expect(push.pushed).toEqual([])
    expect(await push.held()).toEqual([])
    expect(await push.row()).toMatchObject({ status: "done" })
  })
})

test("no summary could be asked for: nothing is held, and it isn't told twice", async () => {
  const push = await newPush(["sent"], quietSummary)
  captureLogs()
  await push.quiet("22:00", "07:00")
  const db = new Proxy(push.db, {
    get(target, name) {
      if (name !== "insert") return Reflect.get(target, name) as unknown
      return (table: typeof jobRuns) => {
        if (table === jobRuns) throw new Error("connection lost")
        return target.insert(table)
      }
    },
  })
  await expect(notify({ ...push, db }, drafts)).rejects.toThrow(
    "query foundation.jobs.enqueue failed"
  )
  expect(await push.db.select().from(heldNotifications)).toEqual([])
  at("2026-12-25T07:01:00Z")
  expect(await notify(push, drafts)).toMatchObject({ status: "sent" })
})

test("the hourly look at notifications fails: the work goes on", async () => {
  const push = await night("sent")
  const db = new Proxy(push.db, {
    get(target, name) {
      if (name === "selectDistinctOn") throw new Error("connection lost")
      return Reflect.get(target, name) as unknown
    },
  })
  await tick({ ...push, db }, new Date())
  push.logs.expectLogged("push.hourly.failed")
  push.logs.expectLogged("job.schedule.ticked", { started: 0 })
  expect(
    await push.db.select().from(jobRuns).where(eq(jobRuns.status, "queued"))
  ).toHaveLength(1)
})
