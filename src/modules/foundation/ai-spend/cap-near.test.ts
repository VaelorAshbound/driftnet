import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test"
import { captureLogs } from "#test/support/logs.ts"
import { newPush } from "#test/support/push.ts"
import { runMessage } from "../jobs/run.ts"
import { tick } from "../jobs/tick.ts"
import { idempotencyKeys, jobRuns, spendEntries } from "../schema.ts"
import { saveCap } from "./caps.ts"
import { tellCapNear } from "./cap-near.ts"

const NOW = new Date("2026-12-15T12:07:00Z")
beforeEach(() => void vi.useFakeTimers({ toFake: ["Date"], now: NOW }))
afterEach(() => void vi.useRealTimers())

async function month(spentCents: number, capCents: number) {
  const push = await newPush(["sent"], tellCapNear)
  if (capCents > 0) await saveCap(push.db, { capCents, expectedVersion: 0 })
  let nth = 0
  let done = 0
  const spend = (cents: number, more = {}) =>
    push.db.insert(spendEntries).values({
      service: "openrouter",
      task: "outreach.draft",
      key: `${(nth += 1)}`,
      status: "settled",
      micros: cents * 10_000,
      createdAt: new Date(),
      ...more,
    })
  if (spentCents > 0) await spend(spentCents)
  const work = async () => {
    for (const { message } of push.queue.slice(done)) {
      done += 1
      await runMessage(push, message)
    }
  }
  return {
    ...push,
    spend,
    work,
    hour: async (at = new Date()) => {
      await tick(push, at)
      await work()
    },
    outcomes: async () =>
      (await push.db.select().from(jobRuns)).map(({ status }) => status),
  }
}

test.each([
  [4799, 6000],
  [5000, 0],
])("%d of %d cents: nothing to tell", async (spent, cap) => {
  const { hour, pushed, queue } = await month(spent, cap)
  await hour()
  expect(queue).toEqual([])
  expect(pushed).toEqual([])
})

test("at 80% you are told, once a month", async () => {
  const logs = captureLogs()
  const { db, hour, said, spend, outcomes } = await month(4920, 6000)
  await hour()
  await hour()
  expect(said()).toMatchObject([
    {
      title: "The monthly cap is near",
      body: "82% is used. AI pauses when the next call might not fit.",
      url: "/more/costs",
    },
  ])
  logs.expectLogged("push.notification.sent", { kind: "system" })
  // Raised, and near again: that is no news in the same month.
  await saveCap(db, { capCents: 7000, expectedVersion: 1 })
  await spend(1500)
  await hour()
  expect(said()).toHaveLength(1)
  // Nor a run each hour that has nothing to do.
  await hour(new Date(NOW.getTime() + 60 * 60_000))
  expect(await outcomes()).toEqual(["done"])
  vi.setSystemTime("2027-01-20T12:07:00Z")
  await spend(7000)
  await hour()
  expect(said()).toHaveLength(2)
  expect(said()[1]).toMatchObject({
    title: "The monthly cap is reached",
    body: "AI is paused until 1 February, or until you raise it.",
  })
})

test("what is only set aside isn't spent", async () => {
  const { hour, spend, pushed } = await month(1000, 6000)
  await spend(4500, { status: "held" })
  await hour()
  expect(pushed).toEqual([])
})

test("raised before it was told, or a new month: not any more", async () => {
  const { db, queue, work, pushed, outcomes } = await month(5000, 6000)
  await tick(
    {
      db,
      jobs: [tellCapNear],
      send: async (message) => void queue.push({ message, delaySeconds: 0 }),
    },
    NOW
  )
  await saveCap(db, { capCents: 9000, expectedVersion: 1 })
  await work()
  expect(pushed).toEqual([])
  expect(await outcomes()).toEqual(["skipped"])

  const late = await month(5000, 6000)
  await tick(late, NOW)
  vi.setSystemTime("2027-01-01T00:07:00Z")
  await late.work()
  expect(late.pushed).toEqual([])
})

test("not near after all, and then it is: you are told", async () => {
  const { db, queue, work, said, hour } = await month(5000, 6000)
  const send = async (message: (typeof queue)[number]["message"]) =>
    void queue.push({ message, delaySeconds: 0 })
  await tick({ db, jobs: [tellCapNear], send }, NOW)
  await saveCap(db, { capCents: 9000, expectedVersion: 1 })
  await work()
  await saveCap(db, { capCents: 6000, expectedVersion: 2 })
  await hour(new Date(NOW.getTime() + 60 * 60_000))
  expect(said()).toHaveLength(1)
})

test("cut off while it was sent: not tried, and failed, each hour", async () => {
  const { db, hour, queue, pushed } = await month(5000, 6000)
  await db.insert(idempotencyKeys).values({
    scope: "foundation.notify",
    key: "cap-near:2026-12",
    claimId: crypto.randomUUID(),
    payloadHash: "0",
    state: "in-flight",
  })
  await hour()
  expect(queue).toEqual([])
  expect(pushed).toEqual([])
})
