import { call } from "@orpc/server"
import type { PgliteDatabase } from "drizzle-orm/pglite"
import { eq } from "drizzle-orm"
import { beforeEach, describe, expect, test } from "vite-plus/test"
import { type Id, newId } from "#/lib/ids.ts"
import {
  forgetLeads,
  moveLead,
  recordSightings,
  SightingInput,
  type Source,
} from "#/modules/leads"
import { noAi, ownersCall } from "../../../../test/support/context.ts"
import { freshDatabase } from "../../../../test/support/database.ts"
import { captureLogs } from "../../../../test/support/logs.ts"
import { leadsRouter } from "../api/router.ts"
import type { LeadId, LeadStatus } from "../contract.ts"
import { leadNotes, leads, leadTombstones } from "../schema.ts"

const map: Source = { id: "sources-places.map", name: "The map" }
let key: string | undefined
const access = { hashKey: () => key, sources: [map] }
const { lead: procedures, note, same } = leadsRouter(access)

let db: PgliteDatabase
beforeEach(async () => {
  key = "made up"
  db = await freshDatabase()
})
const on = () => ({ context: ownersCall({ db }) })

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR
const ago = (ms: number) => new Date(Date.now() - ms)
const ON_DAY_60 = 60 * DAY - HOUR
const A_DAY_LATER = 61 * DAY - HOUR
const ON_DAY_30 = 30 * DAY - HOUR

/** As the runner does it. */
async function forget(signal = new AbortController().signal, its = db) {
  const run = forgetLeads(access.hashKey).prepare({})
  if (!run) throw new Error("not its payload")
  return run(
    {
      db: its,
      signal,
      runId: newId<"JobRun">(),
      attempt: 1,
      isLastAttempt: false,
      idempotencyKey: "x",
    },
    {
      ai: noAi,
      send: async () => undefined,
      push: async () => ({ status: "sent", pushStatus: 201 }),
    }
  )
}
/** Looks at each transaction just before it is over. */
const atTheEndOf = (
  look: (
    tx: Parameters<Parameters<PgliteDatabase["transaction"]>[0]>[0]
  ) => Promise<void>
): PgliteDatabase =>
  Object.assign(Object.create(db) as PgliteDatabase, {
    transaction: (work: Parameters<PgliteDatabase["transaction"]>[0]) =>
      db.transaction(async (tx) => {
        const answer = await work(tx)
        await look(tx)
        return answer
      }),
  })
const recordOne = async (name: string, more: object = {}) => {
  const [answer] = await recordSightings({ db, leads: access }, map, [
    SightingInput.parse({
      itemId: name,
      seenAt: ago(A_DAY_LATER),
      kind: "business",
      name,
      facts: { type: "place" },
      ...more,
    }),
  ])
  return answer
}
async function find(name: string, more: object = {}): Promise<LeadId> {
  const answer = await recordOne(name, more)
  if (!answer?.ok) throw new Error("refused")
  return answer.leadId
}
const site = (name: string) => ({ website: `https://${name}.example/` })
const set = (leadId: LeadId, status: LeadStatus) =>
  call(procedures.setStatus, { leadId, status, expectedVersion: 1 }, on())
async function write(leadId: LeadId): Promise<Id<"Note">> {
  const noteId = newId<"Note">()
  const text = "Called them"
  await call(note.save, { leadId, noteId, text, expectedVersion: 0 }, on())
  return noteId
}
/** So long ago. */
async function dismiss(leadId: LeadId, before = ON_DAY_30 + DAY) {
  await set(leadId, "dismissed")
  await db
    .update(leads)
    .set({ statusAt: ago(before) })
    .where(eq(leads.id, leadId))
}
const remove = (noteId: Id<"Note">) =>
  call(note.remove, { noteId, isRemoved: true }, on())
const names = async () =>
  (await db.select({ name: leads.name }).from(leads))
    .map(({ name }) => name)
    .toSorted()

describe("leads.forget", () => {
  test("there on day 60, gone a day later", async () => {
    await find("Day 60", { seenAt: ago(ON_DAY_60) })
    await find("Day 61")
    await forget()
    expect(await names()).toEqual(["Day 60"])
  })

  test("seen again, its days start again", async () => {
    await find("One")
    await find("One", { seenAt: ago(DAY) })
    await forget()
    expect(await names()).toEqual(["One"])
  })

  test("dismissed, there on day 30 after it, gone a day later", async () => {
    // Whenever it was seen: long ago, or still on the map.
    for (const [seen, seenAt] of [
      ["old", ago(400 * DAY)],
      ["fresh", ago(HOUR)],
    ] as const) {
      await dismiss(await find(`Day 30, ${seen}`, { seenAt }), ON_DAY_30)
      await dismiss(await find(`Day 31, ${seen}`, { seenAt }), ON_DAY_30 + DAY)
    }
    await forget()
    expect(await names()).toEqual(["Day 30, fresh", "Day 30, old"])
  })

  test("dismissed just now, by a wrong tap: not the same night", async () => {
    const leadId = await find("One")
    await set(leadId, "dismissed")
    await forget()
    expect(await names()).toEqual(["One"])
  })

  test("dismissed again, its days start again", async () => {
    const leadId = await find("One", { seenAt: ago(HOUR) })
    await dismiss(leadId)
    for (const [status, expectedVersion] of [
      ["saved", 2],
      ["dismissed", 3],
    ] as const)
      await call(
        procedures.setStatus,
        { leadId, status, expectedVersion },
        on()
      )
    await forget()
    expect(await names()).toEqual(["One"])
  })

  test("brought back, it has all its days again", async () => {
    const back = await find("Brought back")
    await dismiss(back)
    const unsaved = await find("Not saved any more")
    await set(unsaved, "saved")
    for (const leadId of [back, unsaved])
      await call(
        procedures.setStatus,
        { leadId, status: "new", expectedVersion: 2 },
        on()
      )
    await forget()
    const both = ["Brought back", "Not saved any more"]
    expect(await names()).toEqual(both)
    await db.update(leads).set({ statusAt: ago(ON_DAY_60) })
    await forget()
    expect(await names()).toEqual(both)
    await db.update(leads).set({ statusAt: ago(A_DAY_LATER) })
    await forget()
    expect(await names()).toEqual([])
  })

  test("who the owner or a module did something with stays", async () => {
    for (const status of [
      "saved",
      "contacted",
      "talking",
      "won",
      "lost",
    ] as const)
      await set(await find(status), status)
    await write(await find("noted"))
    // A message went out, whatever the status says now.
    const written = await find("written")
    const by = "outreach"
    await moveLead(db, { leadId: written, to: "contacted", by, at: ago(DAY) })
    await db.update(leads).set({ status: "new" }).where(eq(leads.id, written))
    const before = await names()
    expect(before).toHaveLength(7)
    await forget()
    expect(await names()).toEqual(before)
  })

  test("a note holds nobody who was dismissed, nor when it was removed", async () => {
    const dismissed = await find("Dismissed")
    await write(dismissed)
    await dismiss(dismissed)
    await remove(await write(await find("Removed")))
    await forget()
    expect(await names()).toEqual([])
  })

  test("a dismissed one stays away, a new one may come again", async () => {
    await dismiss(await find("Dismissed", site("dismissed")))
    await find("New", site("new"))
    await forget()
    expect(await names()).toEqual([])
    const stones = await db.select().from(leadTombstones)
    expect(new Set(stones.map(({ reason }) => reason))).toEqual(
      new Set(["dismissed"])
    )
    const no = { ok: false, reason: "DISMISSED" }
    expect(await recordOne("Dismissed", site("dismissed"))).toEqual(no)
    expect(await recordOne("Else", site("dismissed"))).toEqual(no)
    expect(await recordOne("New", site("new"))).toMatchObject({
      ok: true,
      isNewLead: true,
    })
  })

  test("a joined one goes only with the lead that stayed", async () => {
    const [one, two] = [await find("One"), await find("Two")]
    await find("One", { seenAt: ago(DAY) })
    await call(same.join, { leadId: one, otherId: two }, on())
    await forget()
    expect(await names()).toEqual(["One", "Two"])
    await db.update(leads).set({ lastSeenAt: ago(A_DAY_LATER) })
    await forget()
    expect(await names()).toEqual([])
  })

  test("taken apart, both stay another 60 days", async () => {
    const [one, two] = [await find("One"), await find("Two")]
    await call(same.join, { leadId: one, otherId: two }, on())
    await call(same.takeApart, { joinedId: two }, on())
    await forget()
    expect(await names()).toEqual(["One", "Two"])
    await db.update(leads).set({ takenApartAt: ago(A_DAY_LATER) })
    await forget()
    expect(await names()).toEqual([])
  })

  test("joined, the days of the one brought back count", async () => {
    const [one, two] = [await find("One"), await find("Two")]
    await dismiss(two)
    await call(
      procedures.setStatus,
      { leadId: two, status: "new", expectedVersion: 2 },
      on()
    )
    await call(same.join, { leadId: one, otherId: two }, on())
    await forget()
    expect(await names()).toEqual(["One", "Two"])
  })

  test("taken apart, a dismissed one stays another 30 days", async () => {
    const [one, two] = [await find("One"), await find("Two")]
    await dismiss(one)
    await dismiss(two)
    await call(same.join, { leadId: one, otherId: two }, on())
    await call(same.takeApart, { joinedId: two }, on())
    await forget()
    expect(await names()).toEqual(["One", "Two"])
    await db.update(leads).set({ takenApartAt: ago(ON_DAY_30 + DAY) })
    await forget()
    expect(await names()).toEqual([])
  })

  test("also when one of them is joined again, into another", async () => {
    const [right, wrong, mine] = [
      await find("Right"),
      await find("Wrong"),
      await find("Mine"),
    ]
    await call(same.join, { leadId: wrong, otherId: mine }, on())
    await call(same.takeApart, { joinedId: mine }, on())
    await call(same.join, { leadId: right, otherId: mine }, on())
    await forget()
    expect(await names()).toEqual(["Mine", "Right", "Wrong"])
  })

  test("dismissed and joined, both stay away", async () => {
    const [one, two] = [
      await find("One", site("one")),
      await find("Two", site("two")),
    ]
    // The later dismissal counts for both.
    await dismiss(one)
    await dismiss(two, ON_DAY_30)
    await call(same.join, { leadId: one, otherId: two }, on())
    await forget()
    expect(await db.$count(leads)).toBe(2)
    await db.update(leads).set({ statusAt: ago(ON_DAY_30 + DAY) })
    await forget()
    expect(await names()).toEqual([])
    const no = { ok: false, reason: "DISMISSED" }
    for (const [name, more] of [
      ["One", {}],
      ["Two", {}],
      ["Else", site("one")],
      ["Else", site("two")],
    ] as const)
      expect(await recordOne(name, more)).toEqual(no)
  })

  test("a note that was removed a day ago is deleted", async () => {
    const leadId = await find("One", { seenAt: ago(DAY) })
    const [old, fresh, kept] = [
      await write(leadId),
      await write(leadId),
      await write(leadId),
    ]
    await remove(old)
    await remove(fresh)
    await db
      .update(leadNotes)
      .set({ removedAt: ago(DAY + HOUR) })
      .where(eq(leadNotes.id, old))
    await forget()
    await db
      .update(leadNotes)
      .set({ removedAt: ago(DAY - HOUR) })
      .where(eq(leadNotes.id, fresh))
    await forget()
    const left = await db.select({ id: leadNotes.id }).from(leadNotes)
    expect(left.map(({ id }) => id).toSorted()).toEqual(
      [fresh, kept].toSorted()
    )
  })

  test("more than it takes at once, and one in between that stays", async () => {
    await db.insert(leads).values(
      Array.from({ length: 620 }, (_, index) => ({
        kind: "business" as const,
        name: `${index}`,
        status: index % 2 ? ("new" as const) : ("dismissed" as const),
        lastSeenAt: ago(A_DAY_LATER),
        changedAt: ago(A_DAY_LATER),
      }))
    )
    const [held] = await db.select().from(leads).where(eq(leads.name, "301"))
    if (!held) throw new Error("no such lead")
    await write(held.id)
    const logs = captureLogs()
    expect(await forget()).toEqual({
      status: "done",
      summary: "619 leads forgotten.",
    })
    expect(await names()).toEqual(["301"])
    logs.expectLogged("leads.forget.finished", {
      level: "info",
      new: 309,
      dismissed: 310,
      notes: 0,
    })
  })

  test("it says how many went, never who", async () => {
    const logs = captureLogs()
    expect(await forget()).toEqual({
      status: "done",
      summary: "Nothing to forget.",
    })
    await find("Marked", site("marked"))
    expect(await forget()).toEqual({
      status: "done",
      summary: "1 lead forgotten.",
    })
    expect(JSON.stringify(logs.lines)).not.toMatch(/marked/i)
  })

  test("without the key it fails, and nobody goes", async () => {
    await find("One")
    key = undefined
    const logs = captureLogs()
    await expect(forget()).rejects.toThrow("LEAD_HASH_KEY is not set")
    logs.expectLogged("leads.hash-key.missing", { level: "error" })
    expect(await names()).toEqual(["One"])
  })

  test("out of time it stops", async () => {
    await find("One")
    await expect(forget(AbortSignal.abort())).rejects.toThrow("aborted")
    expect(await names()).toEqual(["One"])
  })

  test("before the first step, and between two", async () => {
    const noteId = await write(await find("Noted"))
    await remove(noteId)
    await db.update(leadNotes).set({ removedAt: ago(2 * DAY) })
    await expect(forget(AbortSignal.abort())).rejects.toThrow("aborted")
    expect(await db.$count(leadNotes)).toBe(1)

    await db.insert(leads).values(
      Array.from({ length: 300 }, (_, index) => ({
        kind: "business" as const,
        name: `${index}`,
        lastSeenAt: ago(A_DAY_LATER),
        changedAt: ago(A_DAY_LATER),
      }))
    )
    const clock = new AbortController()
    const watched = atTheEndOf(async () => clock.abort())
    const logs = captureLogs()
    await expect(forget(clock.signal, watched)).rejects.toThrow("aborted")
    // What went is gone: nobody counts it later.
    logs.expectLogged("leads.forget.stopped", {
      level: "warn",
      new: 250,
      dismissed: 0,
      notes: 1,
    })
    // The step that was done stays done.
    expect(await db.$count(leads)).toBe(51)
  })

  test("nobody can add one that it is about to forget", async () => {
    await dismiss(await find("Dismissed", site("dismissed")))
    let locks: unknown
    const watched = atTheEndOf(async (tx) => {
      const { rows } = await tx.execute(
        "select mode, count(*)::int as many from pg_locks where locktype = 'advisory' group by mode"
      )
      locks = rows
    })
    await forget(undefined, watched)
    // Its website, and its item.
    expect(locks).toEqual([{ mode: "ExclusiveLock", many: 2 }])
  })
})

describe("leavesAt", () => {
  const inList = async (view: "new" | "dismissed" | "saved" = "new") => {
    const { items } = await call(procedures.list, { view }, on())
    return items.map(({ leavesAt }) => leavesAt)
  }
  const onPage = async (leadId: LeadId) =>
    (await call(procedures.get, { leadId }, on())).leavesAt

  test("in its last 7 days: 60 days after it was last seen", async () => {
    const seenAt = ago(54 * DAY)
    const leadId = await find("One", { seenAt })
    const day60 = new Date(Number(seenAt) + 60 * DAY)
    expect(await inList()).toEqual([day60])
    expect(await onPage(leadId)).toEqual(day60)
  })

  test("from the first of the 7", async () => {
    const leadId = await find("One", { seenAt: ago(53 * DAY + HOUR) })
    expect(await onPage(leadId)).toBeInstanceOf(Date)
  })

  test("not before them", async () => {
    const leadId = await find("One", { seenAt: ago(52 * DAY) })
    expect(await inList()).toEqual([null])
    expect(await onPage(leadId)).toBeNull()
  })

  test("nor for one that stays", async () => {
    const seenAt = ago(54 * DAY)
    const noted = await find("Noted", { seenAt })
    const noteId = await write(noted)
    expect(await inList()).toEqual([null])
    expect(await onPage(noted)).toBeNull()
    await remove(noteId)
    expect(await onPage(noted)).toBeInstanceOf(Date)
    await set(noted, "saved")
    expect(await inList("saved")).toEqual([null])
    // Who was dismissed needs no warning.
    const dismissed = await find("Dismissed", { seenAt })
    await set(dismissed, "dismissed")
    expect(await inList("dismissed")).toEqual([null])
    expect(await onPage(dismissed)).toBeNull()
  })

  test("nor for one that a module wrote to", async () => {
    const leadId = await find("One", { seenAt: ago(54 * DAY) })
    await moveLead(db, {
      leadId,
      to: "contacted",
      by: "outreach",
      at: ago(DAY),
    })
    await db.update(leads).set({ status: "new" })
    expect(await inList()).toEqual([null])
  })

  test("taken apart, the days count from there", async () => {
    const seenAt = ago(59 * DAY)
    const [one, two] = [
      await find("One", { seenAt }),
      await find("Two", { seenAt }),
    ]
    await call(same.join, { leadId: one, otherId: two }, on())
    expect(await inList()).toHaveLength(1)
    await call(same.takeApart, { joinedId: two }, on())
    expect(await inList()).toEqual([null, null])
  })
})
