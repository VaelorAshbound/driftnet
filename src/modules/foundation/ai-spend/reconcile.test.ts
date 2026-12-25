import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vite-plus/test"
import { newId } from "#/lib/ids.ts"
import { fakeAi } from "#test/support/ai.ts"
import { newJobs } from "#test/support/jobs.ts"
import { captureLogs } from "#test/support/logs.ts"
import { cleanUp } from "../jobs/clean-up.ts"
import { tick } from "../jobs/tick.ts"
import { jobRuns, spendEntries } from "../schema.ts"
import { reconcileIfNeeded, reconcileSpend } from "./reconcile.ts"

const NOW = new Date("2026-12-24T04:07:00Z")
const minutesAgo = (minutes: number) =>
  new Date(NOW.getTime() - minutes * 60 * 1000)

beforeEach(() => void vi.useFakeTimers({ toFake: ["Date"], now: NOW }))
afterEach(() => void vi.useRealTimers())

type Entry = Partial<typeof spendEntries.$inferInsert>

/** `used`: what OpenRouter says, in millionths of a dollar. */
async function night(used: number | (() => number), ...entries: Entry[]) {
  const { db } = await newJobs()
  await db.insert(spendEntries).values(
    entries.map((entry, nth) => ({
      service: "openrouter" as const,
      task: "outreach.draft",
      key: `${nth}`,
      status: "unknown" as const,
      micros: 10_000,
      createdAt: minutesAgo(120),
      ...entry,
    }))
  )
  const asked = vi.fn<() => Promise<number>>(async () =>
    typeof used === "number" ? used : used()
  )
  const work = reconcileSpend.prepare({})
  const outcome = await work?.(
    {
      runId: newId<"JobRun">(),
      attempt: 1,
      isLastAttempt: false,
      idempotencyKey: "x",
      db,
      signal: new AbortController().signal,
    },
    {
      send: async () => undefined,
      push: async () => ({ status: "sent", pushStatus: 201 }),
      ai: { ...fakeAi().ai, usedThisMonth: asked },
    }
  )
  const rows = await db.select().from(spendEntries).orderBy(spendEntries.key)
  return {
    outcome,
    asked,
    rows,
    left: rows.map(({ status, micros }) => [status, micros]),
  }
}

const settled = (micros: number, minutes = 120): Entry => ({
  status: "settled",
  micros,
  settledAt: minutesAgo(minutes),
})

describe("what the calls cost of which nobody knew", () => {
  test("is what OpenRouter counted and we didn't", async () => {
    const logs = captureLogs()
    const { outcome, left } = await night(7000, settled(4000), {})
    expect(left).toEqual([
      ["settled", 4000],
      ["settled", 3000],
    ])
    expect(outcome).toEqual({
      status: "done",
      summary: "Found out what 1 call cost.",
    })
    logs.expectLogged("spend.month.reconciled", {
      calls: 1,
      differenceCents: 1,
    })
  })

  test("nothing: it never got there", async () => {
    const { left } = await night(4000, settled(4000), {})
    expect(left[1]).toEqual(["settled", 0])
  })

  test("nothing, and ours were rounded up", async () => {
    const { left } = await night(3999, settled(4000), {})
    expect(left[1]).toEqual(["settled", 0])
  })

  test("less than we know of is about another key: it stays the most", async () => {
    const logs = captureLogs()
    const { outcome, left } = await night(3998, settled(4000), {})
    expect(left[1]).toEqual(["unknown", 10_000])
    expect(outcome).toMatchObject({ status: "skipped" })
    logs.expectLogged("spend.month.unexplained", { calls: 1 })
  })

  test("an estimate that was too high is no sign of another key", async () => {
    const { left } = await night(
      5000,
      settled(4000),
      { ...settled(3000), note: "estimated" },
      {}
    )
    expect(left[2]).toEqual(["settled", 0])
  })

  test("what is worked out here is marked as such", async () => {
    const { rows } = await night(3000, {})
    expect(rows).toMatchObject([{ note: "estimated", micros: 3000 }])
  })

  test("the month turns while OpenRouter answers: that is another month", async () => {
    const { left } = await night(() => {
      vi.setSystemTime(new Date("2027-01-01T00:00:01Z"))
      return 0
    }, {})
    expect(left).toEqual([["unknown", 10_000]])
  })

  test("never more than was set aside: others use the key too", async () => {
    const { left } = await night(9_000_000, settled(4000), {})
    expect(left[1]).toEqual(["settled", 10_000])
  })

  test("several share it, by how much each could have cost", async () => {
    const { outcome, left } = await night(5000, {}, { micros: 30_000 })
    expect(left).toEqual([
      ["settled", 1250],
      ["settled", 3750],
    ])
    expect(outcome).toMatchObject({ summary: "Found out what 2 calls cost." })
  })

  test("one that settled just now may not be in their number yet", async () => {
    // Taken off, it would make the unknown one cheaper than it was.
    const { left } = await night(3000, settled(2000, 59), {})
    expect(left[1]).toEqual(["settled", 3000])
  })

  test("what isn't AI is not in their number", async () => {
    const mail = { ...settled(2000), service: "email", task: null } as const
    const { left } = await night(3000, mail, {})
    expect(left[1]).toEqual(["settled", 3000])
  })

  test("one whose Worker died is one of them", async () => {
    const { left } = await night(3000, { status: "held" })
    expect(left).toEqual([["settled", 3000]])
  })

  test.each([
    ["all is known", settled(4000)],
    ["it is on its way", { status: "held", createdAt: minutesAgo(6) }],
    ["it is too fresh", { createdAt: minutesAgo(59) }],
    ["it was last month", { createdAt: new Date("2026-11-30T23:59:59Z") }],
  ] satisfies [string, Entry][])("%s: nobody is asked", async (_, entry) => {
    const { asked, outcome, left } = await night(0, entry)
    expect(asked).not.toHaveBeenCalled()
    expect(outcome).toMatchObject({ status: "skipped" })
    expect(left).toEqual([[entry.status ?? "unknown", entry.micros ?? 10_000]])
  })
})

describe("the hourly look", () => {
  const entry = {
    service: "openrouter",
    task: "outreach.draft",
    key: "1",
    status: "unknown",
    micros: 5,
    createdAt: minutesAgo(61),
  } as const

  test.each(["unknown", "held"] as const)(
    "finds one that is %s, and has it looked into once a day",
    async (status) => {
      const jobs = await newJobs(reconcileSpend)
      await jobs.db.insert(spendEntries).values({ ...entry, status })
      await tick(jobs, NOW)
      await tick(jobs, new Date(NOW.getTime() + 60 * 60 * 1000))
      expect(await jobs.row()).toMatchObject({
        jobId: "foundation.reconcile-spend",
        idempotencyKey: "2026-12-24",
      })
    }
  )

  test.each([
    ["known", { status: "settled" }],
    ["too fresh", { createdAt: minutesAgo(59) }],
    ["last month's", { createdAt: new Date("2026-11-30T23:59:59Z") }],
    ["a mail", { service: "email" }],
  ] satisfies [string, Entry][])("starts nothing: %s", async (_, more) => {
    const jobs = await newJobs(reconcileSpend)
    await jobs.db.insert(spendEntries).values({ ...entry, ...more })
    await reconcileIfNeeded(jobs, NOW)
    expect(await jobs.db.select().from(jobRuns)).toEqual([])
  })

  test("that goes wrong is no reason to stop", async () => {
    const logs = captureLogs()
    const jobs = await newJobs()
    await jobs.execute("alter table spend_entries rename to gone")
    await tick(jobs, NOW)
    logs.expectLogged("spend.hourly.failed")
    logs.expectLogged("job.schedule.ticked")
  })
})

test("after a week the nightly clean-up takes what a model said, not what it cost", async () => {
  const { db } = await newJobs()
  const day = 24 * 60
  await db.insert(spendEntries).values(
    [8, 6].map((days) => ({
      ...settled(5),
      service: "openrouter" as const,
      task: "outreach.draft",
      status: "settled" as const,
      micros: 5,
      key: `${days}`,
      answer: { output: "Dear Jane" },
      createdAt: minutesAgo(days * day),
    }))
  )
  await cleanUp.prepare({})?.(
    {
      runId: newId<"JobRun">(),
      attempt: 1,
      isLastAttempt: false,
      idempotencyKey: "x",
      db,
      signal: new AbortController().signal,
    },
    {
      send: async () => undefined,
      push: async () => ({ status: "sent", pushStatus: 201 }),
      ai: fakeAi().ai,
    }
  )
  const rows = await db.select().from(spendEntries).orderBy(spendEntries.key)
  expect(rows).toMatchObject([
    { key: "6", micros: 5, answer: { output: "Dear Jane" } },
    { key: "8", micros: 5, answer: null },
  ])
})
