import type { InferContractRouterInputs } from "@orpc/contract"
import { call } from "@orpc/server"
import type { PgliteDatabase } from "drizzle-orm/pglite"
import { eq } from "drizzle-orm"
import { beforeEach, describe, expect, test } from "vite-plus/test"
import { newId } from "#/lib/ids.ts"
import {
  BY_HAND,
  recordSightings,
  SightingInput,
  type Source,
} from "#/modules/leads"
import { callOf, ownersCall } from "../../../../test/support/context.ts"
import { freshDatabase } from "../../../../test/support/database.ts"
import { taken } from "../../../../test/support/leads.ts"
import { captureLogs } from "../../../../test/support/logs.ts"
import { leadsRouter } from "../api/router.ts"
import type { LeadId, leadsContract } from "../contract.ts"
import { leadEvents, leadKeys, leads, leadSightings } from "../schema.ts"

const map: Source = { id: "sources-places.map", name: "The map" }
const access = { hashKey: () => "made up", sources: [map, BY_HAND] }
const procedures = leadsRouter(access).lead

let db: PgliteDatabase
beforeEach(async () => {
  db = await freshDatabase()
})

type Entry = InferContractRouterInputs<typeof leadsContract>["lead"]["add"]
const add = (entry: Partial<Entry>) =>
  taken(
    call(
      procedures.add,
      { entryId: newId<"Entry">(), ...entry },
      { context: ownersCall({ db }) }
    )
  )
const leadOf = async (leadId: LeadId) => {
  const [lead] = await db.select().from(leads).where(eq(leads.id, leadId))
  return lead
}
const fromTheMap = async (more: object = {}) => {
  const [answer] = await recordSightings({ db, leads: access }, map, [
    SightingInput.parse({
      itemId: "1",
      seenAt: new Date("2026-06-01"),
      kind: "business",
      name: "Larkhaven Bakery",
      website: "https://larkhaven.example/",
      facts: { type: "place" },
      ...more,
    }),
  ])
  if (!answer?.ok) throw new Error("refused")
  return answer.leadId
}

describe("lead.add", () => {
  test("a website and a name: a new lead, with its sighting", async () => {
    const entryId = newId<"Entry">()
    const { result, leadId } = await add({
      entryId,
      website: "www.larkhaven.example/shop",
      name: "Larkhaven Bakery",
    })
    expect(result).toBe("added")
    expect(await leadOf(leadId)).toMatchObject({
      kind: "business",
      name: "Larkhaven Bakery",
      website: "https://www.larkhaven.example/shop",
      status: "new",
      version: 1,
    })
    expect(await db.select().from(leadSightings)).toMatchObject([
      {
        leadId,
        sourceId: "leads.by-hand",
        itemId: entryId,
        facts: { type: "by-hand" },
      },
    ])
    expect(await db.$count(leadKeys, eq(leadKeys.isIdentity, true))).toBe(1)
  })

  test("the list says where it is from", async () => {
    await add({ name: "Jordan Sample" })
    const page = await call(
      procedures.list,
      { view: "new" },
      { context: ownersCall({ db }) }
    )
    expect(page.items).toMatchObject([
      { name: "Jordan Sample", newest: { sourceName: "Added by hand" } },
    ])
  })

  test.each([
    ["https://www.larkhaven.example/shop?x=1", "larkhaven.example"],
    ["shop.larkhaven.example", "larkhaven.example"],
    ["https://www.instagram.com/larkhaven/", "instagram.com/larkhaven"],
    ["https://müller.example/shop", "müller.example"],
    ["facebook.com/profile.php?id=123", "facebook.com/profile.php?id=123"],
  ])("only a website, %s: that is its name", async (website, name) => {
    const { leadId } = await add({ website })
    expect((await leadOf(leadId))?.name).toBe(name)
  })

  test("the same website twice is one lead, and it says so", async () => {
    const first = await add({ website: "larkhaven.example", name: "One" })
    const again = await add({ website: "http://larkhaven.example/", name: "2" })
    expect(again).toEqual({ result: "known", leadId: first.leadId })
    expect((await leadOf(first.leadId))?.name).toBe("One")
    expect(await db.$count(leadSightings)).toBe(2)
  })

  test("the same name twice is two leads", async () => {
    const first = await add({ name: "Jordan Sample" })
    const second = await add({ name: "Jordan Sample" })
    expect(second.result).toBe("added")
    expect(second.leadId).not.toBe(first.leadId)
  })

  test("one a source found: known, as it is, and its days start again", async () => {
    const leadId = await fromTheMap()
    await db.update(leads).set({ status: "talking" })
    expect(await add({ website: "larkhaven.example" })).toEqual({
      result: "known",
      leadId,
    })
    const lead = await leadOf(leadId)
    expect(lead).toMatchObject({ name: "Larkhaven Bakery", status: "talking" })
    expect(lead?.lastSeenAt.getTime()).toBeGreaterThan(Date.now() - 60_000)
  })

  test("one that was dismissed comes back, and it says so", async () => {
    const leadId = await fromTheMap()
    await db.update(leads).set({ status: "dismissed" })
    expect(await add({ website: "larkhaven.example" })).toEqual({
      result: "was-dismissed",
      leadId,
    })
    expect(await leadOf(leadId)).toMatchObject({ status: "new", version: 2 })
    expect(await db.select().from(leadEvents)).toMatchObject([
      { leadId, type: "leads.moved", title: "New" },
    ])
    const [event] = await db.select().from(leadEvents)
    expect(event?.at.getTime()).toBeGreaterThan(Date.now() - 60_000)
  })
})

describe("sent again", () => {
  test("the first answer, and nothing twice", async () => {
    const entry = { entryId: newId<"Entry">(), website: "larkhaven.example" }
    const first = await add(entry)
    expect(first.result).toBe("added")
    expect(await add(entry)).toEqual(first)
    expect(await db.$count(leads)).toBe(1)
    expect(await db.$count(leadSightings)).toBe(1)
  })

  test("other content with that id is refused", async () => {
    const entryId = newId<"Entry">()
    await add({ entryId, name: "One" })
    await expect(add({ entryId, name: "Two" })).rejects.toMatchObject({
      code: "IDEMPOTENCY_KEY_REUSED",
    })
    const website = "larkhaven.example"
    await expect(add({ entryId, name: "One", website })).rejects.toMatchObject({
      code: "IDEMPOTENCY_KEY_REUSED",
    })
    expect(await db.$count(leads)).toBe(1)
  })

  test("after the claim is cleaned away it is still one", async () => {
    const entry = { entryId: newId<"Entry">(), name: "Jordan Sample" }
    const { leadId } = await add(entry)
    await db.execute("delete from idempotency_keys")
    expect(await add(entry)).toEqual({ result: "known", leadId })
    expect(await db.$count(leadSightings)).toBe(1)
    // An old form changes nothing any more.
    await db.update(leads).set({ status: "dismissed" })
    const before = await leadOf(leadId)
    await db.execute("delete from idempotency_keys")
    expect(await add(entry)).toEqual({ result: "known", leadId })
    expect(await leadOf(leadId)).toEqual(before)
  })

  test("the claim keeps ids, and nothing that was typed", async () => {
    await add({ website: "larkhaven.example", name: "Marked name" })
    const { rows } = await db.execute("select * from idempotency_keys")
    expect(rows).toHaveLength(1)
    expect(JSON.stringify(rows)).not.toMatch(/marked|larkhaven/i)
  })

  test("nor a hash that anybody could try websites against", async () => {
    const entry = { entryId: newId<"Entry">(), website: "larkhaven.example" }
    const claimedWith = async (key: string) => {
      const { lead } = leadsRouter({ ...access, hashKey: () => key })
      await call(lead.add, entry, { context: ownersCall({ db }) })
      const { rows } = await db.execute<{ payload_hash: string }>(
        "delete from idempotency_keys returning payload_hash"
      )
      return rows[0]?.payload_hash
    }
    const first = await claimedWith("one key")
    expect(first).toMatch(/^[0-9a-f]{64}$/)
    expect(await claimedWith("one key")).toBe(first)
    expect(await claimedWith("another key")).not.toBe(first)
  })
})

describe("what doesn't fit", () => {
  test.each<[string, Partial<Entry>]>([
    ["neither", {}],
    ["an empty website", { website: "  " }],
    ["a name with nothing to read", { name: "\u200b" }],
    ["a name that is too long", { name: "a".repeat(201) }],
  ])("%s", async (_, entry) => {
    await expect(add(entry)).rejects.toMatchObject({
      code: "BAD_REQUEST",
    })
    expect(await db.$count(leads)).toBe(0)
  })

  test.each([
    "larkhaven",
    "https://a:b@larkhaven.example",
    "mailto:owner@example.com",
  ])("%s is told to its field, and the id stays free", async (website) => {
    const entryId = newId<"Entry">()
    await expect(
      add({ entryId, website, name: "Larkhaven" })
    ).rejects.toMatchObject({
      code: "VALIDATION_FAILED",
      data: { issues: [{ path: ["website"] }] },
    })
    const { result } = await add({ entryId, website: "larkhaven.example" })
    expect(result).toBe("added")
  })

  test("nobody but the owner", async () => {
    await expect(
      call(
        procedures.add,
        { entryId: newId<"Entry">(), name: "One" },
        { context: callOf({ db }) }
      )
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" })
  })
})

test("logged once, and nothing about anybody", async () => {
  const entry = {
    entryId: newId<"Entry">(),
    website: "marked.example",
    name: "Marked name",
  }
  const logs = captureLogs()
  const { leadId } = await add(entry)
  await add(entry)
  const added = logs.lines.filter(({ event }) => event === "leads.lead.added")
  expect(added).toHaveLength(1)
  logs.expectLogged("leads.lead.added", {
    level: "info",
    leadId,
    result: "added",
  })
  expect(JSON.stringify(logs.lines)).not.toMatch(/marked/i)
})

test("one that comes back is logged as a move, too", async () => {
  const leadId = await fromTheMap()
  await db.update(leads).set({ status: "dismissed" })
  const logs = captureLogs()
  await add({ website: "larkhaven.example" })
  logs.expectLogged("leads.lead.moved", {
    level: "info",
    leadId,
    from: "dismissed",
    to: "new",
    by: "owner",
  })
})
