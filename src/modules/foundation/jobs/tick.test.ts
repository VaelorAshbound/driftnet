import { afterEach, describe, expect, test, vi } from "vite-plus/test"
import { z } from "zod"
import { newId } from "#/lib/ids.ts"
import { newJobs } from "#test/support/jobs.ts"
import { captureLogs } from "#test/support/logs.ts"
import {
  idempotencyKeys,
  jobRuns,
  rateLimits,
  sessions,
  users,
  verifications,
} from "../schema.ts"
import { cleanUp } from "./clean-up.ts"
import { defineJob } from "./define.ts"
import { runMessage } from "./run.ts"
import type { Schedule } from "./schedule.ts"
import { tick } from "./tick.ts"

const NOW = new Date("2026-12-24T21:07:00Z")
const daysAgo = (days: number) =>
  new Date(NOW.getTime() - days * 24 * 60 * 60 * 1000)

const jobOf = (schedule?: Schedule) =>
  defineJob({
    id: "radar.look",
    title: "Look around",
    payload: z.object({}),
    maxAttempts: 1,
    timeoutSeconds: 10,
    ...(schedule && { schedule }),
    run: async () => ({ status: "done" }),
  })

const atNow = () => vi.useFakeTimers({ toFake: ["Date"], now: NOW })
afterEach(() => void vi.useRealTimers())

describe("the hourly look", () => {
  test("starts what is due, once per slot", async () => {
    atNow()
    const { db, queue, ...deps } = await newJobs(
      jobOf({ every: "day", hour: 3 })
    )
    const logs = captureLogs()
    await tick({ db, ...deps }, NOW)
    await tick({ db, ...deps }, new Date("2026-12-25T02:07:00Z"))
    expect(await db.select().from(jobRuns)).toMatchObject([
      { jobId: "radar.look", idempotencyKey: "2026-12-24T03:00:00.000Z" },
    ])
    await tick({ db, ...deps }, new Date("2026-12-25T03:07:00Z"))
    expect(await db.select().from(jobRuns)).toHaveLength(2)
    expect(queue).toHaveLength(2)
    logs.expectLogged("job.schedule.ticked", { started: 1, late: 0, lost: 0 })
    logs.expectLogged("job.schedule.ticked", { started: 0, late: 0, lost: 0 })
  })

  test("leaves a job without a schedule alone", async () => {
    const { db, ...deps } = await newJobs(jobOf())
    await tick({ db, ...deps }, NOW)
    expect(await db.select().from(jobRuns)).toEqual([])
  })

  test("says it again for a run whose message got lost", async () => {
    atNow()
    const { db, queue, ...deps } = await newJobs(jobOf())
    const minutesAgo = (minutes: number) =>
      new Date(NOW.getTime() - minutes * 60_000)
    const waiting = { jobId: "radar.look", payloadHash: "", payload: {} }
    const [late] = await db
      .insert(jobRuns)
      .values([
        { ...waiting, idempotencyKey: "a", attempt: 1, dueAt: minutesAgo(11) },
        { ...waiting, idempotencyKey: "b", dueAt: minutesAgo(9) },
      ])
      .returning()
    await tick({ db, ...deps }, NOW)
    expect(queue).toEqual([
      { message: { runId: late?.id, attempt: 2 }, delaySeconds: 0 },
    ])
  })
})

describe("the nightly clean-up", () => {
  test("leaves the slot of a month until the next one is asked for", async () => {
    const at = (day: string) => {
      const now = new Date(`${day}T03:07:00Z`)
      vi.useFakeTimers({ toFake: ["Date"], now })
      return now
    }
    const monthly = jobOf({ every: "month", day: 1, hour: 3 })
    const { db, ...rest } = await newJobs(cleanUp, monthly)
    const deps = { db, ...rest }
    const first = at("2027-01-01")
    await tick(deps, first)
    await db.update(jobRuns).set({ status: "done", createdAt: first })
    // By hand in between: the slot's row isn't the latest any more.
    await db.insert(jobRuns).values({
      jobId: monthly.id,
      idempotencyKey: "by hand",
      payloadHash: "",
      status: "done",
      createdAt: at("2027-01-05"),
    })
    const last = at("2027-01-31")
    await cleanUp.prepare({})?.({ db } as never, {} as never)
    await tick(deps, last)
    const runs = await db.select().from(jobRuns)
    const slots = runs.filter(({ jobId }) => jobId === monthly.id)
    expect(slots.map(({ idempotencyKey }) => idempotencyKey)).toEqual([
      "2027-01-01T03:00:00.000Z",
      "by hand",
    ])
  })

  test("drops old runs, but no job's latest, and no failure you haven't seen", async () => {
    atNow()
    const deps = await newJobs(cleanUp)
    const { db } = deps
    const run = (idempotencyKey: string, days: number, more = {}) => ({
      jobId: "radar.look",
      idempotencyKey,
      payloadHash: "",
      status: "done" as const,
      createdAt: daysAgo(days),
      ...more,
    })
    await db.insert(jobRuns).values([
      run("old", 63),
      run("old, skipped", 63, { status: "skipped" }),
      run("old, dismissed", 63, {
        status: "failed",
        dismissedAt: daysAgo(14),
      }),
      run("old, failed", 63, { status: "failed" }),
      run("old, waiting", 63, { status: "queued" }),
      run("not that old", 61),
      run("old, but the latest", 90, { jobId: "radar.monthly" }),
    ])
    await tick(deps, NOW)
    const [message] = deps.queue
      .filter(({ message: { attempt } }) => attempt === 1)
      .slice(-1)
    await runMessage(deps, message?.message)
    const left = await db.select().from(jobRuns)
    expect(left.map((row) => row.idempotencyKey).toSorted()).toEqual([
      "2026-12-24T03:00:00.000Z",
      "not that old",
      "old, but the latest",
      "old, failed",
      "old, waiting",
    ])
    expect(left).toContainEqual(
      expect.objectContaining({ jobId: "foundation.clean-up", status: "done" })
    )
  })

  test("drops sign-ins that are over, and no other", async () => {
    atNow()
    const deps = await newJobs(cleanUp)
    const { db } = deps
    const [owner] = await db
      .insert(users)
      .values({ name: "Owner", email: "owner@example.com" })
      .returning()
    const signIn = { userId: owner?.id ?? "", method: "password" as const }
    await db.insert(sessions).values([
      { ...signIn, token: "old", expiresAt: daysAgo(2) },
      { ...signIn, token: "new", expiresAt: daysAgo(-1) },
    ])
    await tick(deps, NOW)
    await runMessage(deps, deps.queue[0]?.message)
    expect(await db.select().from(sessions)).toMatchObject([{ token: "new" }])
  })

  test("drops keys, codes and counts that are over", async () => {
    atNow()
    const deps = await newJobs(cleanUp)
    const { db } = deps
    const claimed = { scope: "test.x", payloadHash: "", claimId: newId() }
    await db.insert(idempotencyKeys).values([
      { ...claimed, key: "old", createdAt: daysAgo(31) },
      { ...claimed, key: "new", createdAt: daysAgo(29) },
    ])
    const link = { value: "x" }
    await db.insert(verifications).values([
      { ...link, identifier: "old", expiresAt: daysAgo(2) },
      { ...link, identifier: "new", expiresAt: daysAgo(-1) },
    ])
    await db.insert(rateLimits).values([
      { key: "old", count: 1, lastRequest: daysAgo(2).getTime() },
      { key: "new", count: 1, lastRequest: NOW.getTime() },
    ])
    await tick(deps, NOW)
    await runMessage(deps, deps.queue[0]?.message)
    const keys = await db.select().from(idempotencyKeys)
    expect(keys.map(({ key }) => key)).toEqual(["new"])
    const links = await db.select().from(verifications)
    expect(links.map(({ identifier }) => identifier)).toEqual(["new"])
    const counts = await db.select().from(rateLimits)
    expect(counts.map(({ key }) => key)).toEqual(["new"])
  })
})
