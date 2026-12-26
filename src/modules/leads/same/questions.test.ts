import { call } from "@orpc/server"
import type { PgliteDatabase } from "drizzle-orm/pglite"
import { eq } from "drizzle-orm"
import { beforeEach, describe, expect, test } from "vite-plus/test"
import { newId } from "#/lib/ids.ts"
import { recordSightings, SightingInput, type Source } from "#/modules/leads"
import { callOf, ownersCall } from "../../../../test/support/context.ts"
import { freshDatabase } from "../../../../test/support/database.ts"
import { plansOf } from "../../../../test/support/explain.ts"
import { taken } from "../../../../test/support/leads.ts"
import { captureLogs } from "../../../../test/support/logs.ts"
import { leadsRouter } from "../api/router.ts"
import type { LeadId } from "../contract.ts"
import { compare } from "../identity/keys.ts"
import { leadKeys, leadNotSame, leads } from "../schema.ts"

const map: Source = { id: "sources-places.map", name: "The map" }
const board: Source = { id: "sources-jobs.board", name: "The board" }
const access = { hashKey: () => "made up", sources: [map, board] }
const { lead: procedures, same } = leadsRouter(access)

let db: PgliteDatabase
beforeEach(async () => {
  db = await freshDatabase()
})
const context = () => ownersCall({ db })
const get = (leadId: LeadId) =>
  call(procedures.get, { leadId }, { context: context() })
const refuse = (leadId: LeadId, otherId: LeadId) =>
  call(same.refuse, { leadId, otherId }, { context: context() })
/** What a lead is asked about, and why. */
const asked = async (leadId: LeadId) =>
  (await get(leadId)).questions.map(({ other, because }) => [
    other.leadId,
    because,
  ])
const marks = async () => {
  const { items } = await call(
    procedures.list,
    { view: "new" },
    { context: context() }
  )
  return Object.fromEntries(
    items.map(({ leadId, hasQuestion }) => [leadId, hasQuestion])
  )
}

let items = 0
async function find(more: object = {}, source = map): Promise<LeadId> {
  items += 1
  const [answer] = await recordSightings({ db, leads: access }, source, [
    SightingInput.parse({
      itemId: `${items}`,
      seenAt: new Date("2026-06-01"),
      kind: "business",
      name: `Studio ${items}`,
      facts: { type: "place" },
      ...more,
    }),
  ])
  if (!answer?.ok) throw new Error("refused")
  return answer.leadId
}
const site = (name: string) => ({ website: `https://${name}.example` })
const profile = { network: "hacker-news", account: "jordansample" }
const name = "Larkhaven Bakery"

describe("asked on both leads, and why", () => {
  test.each([
    ["profile", { ...site("a"), profile }, { ...site("b"), profile }],
    [
      "email",
      { ...site("a"), email: "owner@c.example" },
      { ...site("b"), email: "owner@c.example" },
    ],
    ["website", site("a"), { email: "jordan@a.example" }],
    ["name", { name }, { ...site("a"), name }],
  ])("%s", async (reason, a, b) => {
    const [one, two] = [await find(a), await find(b)]
    await find(site("other"))
    expect(await asked(one)).toEqual([[two, [reason]]])
    expect(await asked(two)).toEqual([[one, [reason]]])
  })

  test("all the reasons, the surest first", async () => {
    const one = await find({ name, profile })
    const two = await find({ ...site("a"), name, profile })
    expect(await asked(one)).toEqual([[two, ["profile", "name"]]])
  })

  test("two websites with one name are two", async () => {
    const [one, two] = [
      await find({ ...site("a"), name }),
      await find({ ...site("b"), name }),
    ]
    expect([await asked(one), await asked(two)]).toEqual([[], []])
    expect(await marks()).toEqual({ [one]: false, [two]: false })
  })

  test.each([
    [
      "a page is a site too",
      { website: "https://facebook.com/larkhaven", name },
      { ...site("a"), name },
    ],
    [
      "nor does a mail service that many share",
      { ...site("a"), email: "one@gmail.com" },
      { ...site("b"), email: "two@gmail.com" },
    ],
  ])("no mark in the list: %s", async (_, a, b) => {
    const [one, two] = [await find(a), await find(b)]
    expect([await asked(one), await asked(two)]).toEqual([[], []])
    expect(await marks()).toEqual({ [one]: false, [two]: false })
  })

  test("a page and a domain are as sure: the newest first", async () => {
    const one = await find({ ...site("a"), email: "a@b.example" })
    const page = "https://facebook.com/larkhaven"
    const [older, newer] = [
      await find(site("b")),
      await find({ website: page }),
    ]
    await db.insert(leadKeys).values({
      type: "page",
      value: "facebook.com/larkhaven",
      isIdentity: false,
      leadId: one,
      cameWithId: one,
    })
    expect((await asked(one)).map(([id]) => id)).toEqual([newer, older])
  })

  test("the database finds what the pure rule says, for each pair", async () => {
    const sites = [{}, site("a"), site("b"), { website: "facebook.com/a" }]
    const ways = [
      {},
      { email: "owner@a.example" },
      { profile },
      { email: "x@gmail.com", profile },
    ]
    for (const one of sites)
      for (const way of ways)
        for (const source of [map, board])
          await find(
            {
              ...one,
              ...way,
              name,
              facts: { type: source === board ? "job" : "place" },
            },
            source
          )
    const keys = await db.select().from(leadKeys)
    const ids = [...new Set(keys.map(({ leadId }) => leadId))]
    const keysOf = (id: LeadId) => keys.filter(({ leadId }) => leadId === id)
    expect(ids.length).toBeGreaterThan(5)
    const has = await marks()
    for (const id of ids) {
      const others = ids
        .filter((other) => other !== id)
        .map((other) => [other, compare(keysOf(id), keysOf(other))] as const)
        .filter(([, reasons]) => reasons.length > 0)
      const found = await asked(id)
      expect(found).toHaveLength(Math.min(others.length, 5))
      for (const question of found) expect(others).toContainEqual(question)
      expect(has[id]).toBe(others.length > 0)
    }
  })
})

test("the other is shown as in the list", async () => {
  const one = await find({ name })
  await find({ ...site("a"), name, title: "We bake" })
  const { items } = await call(
    procedures.list,
    { view: "new" },
    { context: context() }
  )
  const { questions } = await get(one)
  expect(questions.map(({ other }) => other)).toEqual([items[0]])
  expect(items[0]).toMatchObject({
    newest: { sourceName: "The map", line: "We bake" },
    hasQuestion: true,
  })
})

test("at most five, the surest first and then the newest", async () => {
  const one = await find({ name, profile })
  const sure = await find({ ...site("a"), profile })
  const named: LeadId[] = []
  for (let i = 0; i < 6; i += 1) named.push(await find({ name }))
  expect((await asked(one)).map(([id]) => id)).toEqual([
    sure,
    ...named.toReversed().slice(0, 4),
  ])
})

describe("not the same", () => {
  test("never asked again, on neither, also after new sightings", async () => {
    const [one, two] = [
      await find({ name, itemId: "one" }),
      await find({ name }),
    ]
    const three = await find({ name })
    expect(await refuse(two, one)).toEqual({ changed: true })
    const again = { itemId: "one", seenAt: new Date("2026-07-01") }
    expect(await find({ name, ...again, title: "New" })).toBe(one)
    expect(await asked(one)).toEqual([[three, ["name"]]])
    expect(await asked(two)).toEqual([[three, ["name"]]])
    await refuse(one, three)
    expect(await marks()).toEqual({ [one]: false, [two]: true, [three]: true })
  })

  test("said twice, also from the other one, it is one answer", async () => {
    const [one, two] = [await find({ name }), await find({ name })]
    await refuse(one, two)
    expect(await refuse(one, two)).toEqual({ changed: false })
    expect(await refuse(two, one)).toEqual({ changed: false })
    expect(await db.$count(leadNotSame)).toBe(1)
  })

  test("a lead and itself, or one that is gone", async () => {
    const one = await find({ name })
    expect(await refuse(one, one)).toEqual({ changed: false })
    const gone = newId<"Lead">()
    for (const [a, b] of [
      [one, gone],
      [gone, one],
      [gone, gone],
    ] as const)
      await expect(refuse(a, b)).rejects.toMatchObject({ code: "NOT_FOUND" })
  })

  test("it goes with a lead, from both sides", async () => {
    const [one, two] = [await find({ name }), await find({ name })]
    const three = await find({ name })
    await refuse(one, two)
    await refuse(two, three)
    await db.delete(leads).where(eq(leads.id, two))
    expect(await db.$count(leadNotSame)).toBe(0)
  })

  test("nobody but the owner", async () => {
    const [one, two] = [await find({ name }), await find({ name })]
    await expect(
      call(
        same.refuse,
        { leadId: one, otherId: two },
        { context: callOf({ db }) }
      )
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" })
  })
})

test("it reads the index, however many leads there are", async () => {
  const leadId = await find({ name })
  await find({ name })
  const plans = await plansOf(db, async () => {
    await get(leadId)
    await marks()
  })
  const ofKeys = plans.filter((plan) => plan.includes("lead_keys"))
  expect(ofKeys.length).toBeGreaterThanOrEqual(2)
  expect(ofKeys.join("\n")).toContain("lead_keys_value")
  expect(ofKeys.join("\n")).not.toContain("Seq Scan on lead_keys")
})

describe("logged when it comes up, with the reasons and no names", () => {
  const events = (logs: ReturnType<typeof captureLogs>, event: string) =>
    logs.lines.filter((line) => line.event === event)

  test("by a sighting: once, and not when a page shows it", async () => {
    const one = await find({ name })
    const logs = captureLogs()
    const two = await find({ name, itemId: "again" })
    await get(one)
    await marks()
    // Only seen again, and with a key that asks nothing new.
    const seenAt = new Date("2026-07-01")
    await find({ name, itemId: "again", seenAt })
    await find({
      name,
      itemId: "again",
      seenAt: new Date("2026-07-02"),
      email: "new@gmail.com",
    })
    expect(events(logs, "leads.question.asked")).toHaveLength(1)
    logs.expectLogged("leads.question.asked", {
      level: "info",
      leadId: two,
      otherId: one,
      because: ["name"],
    })
    expect(JSON.stringify(logs.lines)).not.toMatch(/larkhaven/i)
  })

  test("by a known lead that shows something new", async () => {
    const one = await find({ ...site("a"), profile })
    const two = await find({ ...site("b"), itemId: "b" })
    const logs = captureLogs()
    await find({
      ...site("b"),
      itemId: "b",
      profile,
      seenAt: new Date("2026-07-01"),
    })
    logs.expectLogged("leads.question.asked", {
      leadId: two,
      otherId: one,
      because: ["profile"],
    })
  })

  test("by an entry by hand", async () => {
    const one = await find({ name })
    const logs = captureLogs()
    const { leadId } = await taken(
      call(
        procedures.add,
        { entryId: newId<"Entry">(), name },
        { context: context() }
      )
    )
    logs.expectLogged("leads.question.asked", {
      leadId,
      otherId: one,
      because: ["name"],
    })
  })

  test("by the owner's change of only its name", async () => {
    const one = await find({ name })
    const two = await find({ name: "Harbour Books", itemId: "b" })
    const logs = captureLogs()
    await call(
      procedures.update,
      { leadId: two, patch: { name }, expectedVersion: 1 },
      { context: context() }
    )
    logs.expectLogged("leads.question.asked", {
      leadId: two,
      otherId: one,
      because: ["name"],
    })
  })

  test("by the owner's change: another name, or no website", async () => {
    const one = await find({ ...site("a"), name })
    const two = await find(site("b"))
    const update = (patch: object, expectedVersion: number) =>
      call(
        procedures.update,
        { leadId: two, patch, expectedVersion },
        { context: context() }
      )
    const logs = captureLogs()
    await update({ name }, 1)
    expect(events(logs, "leads.question.asked")).toEqual([])
    await update({ website: null }, 2)
    await update({ kind: "person" }, 3)
    expect(events(logs, "leads.question.asked")).toHaveLength(1)
    logs.expectLogged("leads.question.asked", {
      leadId: two,
      otherId: one,
      because: ["name"],
    })
  })

  test("not by one that was there, and now is among the five", async () => {
    const one = await find({ name })
    const oldest = await find({ name })
    // Asked about first, until the lead has a website too.
    for (const at of ["a", "b", "c", "d", "e"])
      await find({ ...site(at), name })
    expect((await asked(one)).map(([id]) => id)).not.toContain(oldest)
    const logs = captureLogs()
    await call(
      procedures.update,
      {
        leadId: one,
        patch: { website: "mine.example" },
        expectedVersion: 1,
      },
      { context: context() }
    )
    expect((await asked(one)).map(([id]) => id)).toEqual([oldest])
    expect(events(logs, "leads.question.asked")).toEqual([])
  })

  test("and the answer, once", async () => {
    const [one, two] = [await find({ name }), await find({ name })]
    const logs = captureLogs()
    await refuse(one, two)
    await refuse(two, one)
    expect(events(logs, "leads.question.refused")).toHaveLength(1)
    logs.expectLogged("leads.question.refused", {
      level: "info",
      leadId: one,
      otherId: two,
    })
  })
})
