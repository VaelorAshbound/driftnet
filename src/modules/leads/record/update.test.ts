import type { InferContractRouterInputs } from "@orpc/contract"
import { call } from "@orpc/server"
import type { PgliteDatabase } from "drizzle-orm/pglite"
import { eq } from "drizzle-orm"
import { beforeEach, describe, expect, test } from "vite-plus/test"
import { newId } from "#/lib/ids.ts"
import {
  readLeadChanges,
  recordSightings,
  SightingInput,
  type Source,
} from "#/modules/leads"
import { callOf, ownersCall } from "../../../../test/support/context.ts"
import { freshDatabase } from "../../../../test/support/database.ts"
import { captureLogs } from "../../../../test/support/logs.ts"
import { leadsRouter } from "../api/router.ts"
import type { LeadId, leadsContract } from "../contract.ts"
import { leadKeys, leads } from "../schema.ts"

const map: Source = { id: "sources-places.map", name: "The map" }
const board: Source = { id: "sources-jobs.board", name: "The board" }
const access = { hashKey: () => "made up", sources: [map, board] }
const { update } = leadsRouter(access).lead

let db: PgliteDatabase
beforeEach(async () => {
  db = await freshDatabase()
})

type Input = InferContractRouterInputs<typeof leadsContract>["lead"]["update"]
const change = (leadId: LeadId, patch: Input["patch"], expectedVersion = 1) =>
  call(
    update,
    { leadId, patch, expectedVersion },
    { context: ownersCall({ db }) }
  )
async function find(itemId: string, more: object = {}, source = map) {
  const [answer] = await recordSightings({ db, leads: access }, source, [
    SightingInput.parse({
      itemId,
      seenAt: new Date(Date.UTC(2026, 5, 1)),
      kind: "business",
      name: "Larkhaven Bakery",
      website: "https://larkhaven.example",
      facts: { type: "place" },
      ...more,
    }),
  ])
  if (!answer?.ok) throw new Error("refused")
  return answer.leadId
}
const leadOf = async (leadId: LeadId) => {
  const [lead] = await db.select().from(leads).where(eq(leads.id, leadId))
  return lead
}
const keysOfLead = async (leadId: LeadId) =>
  (await db.select().from(leadKeys).where(eq(leadKeys.leadId, leadId)))
    .map(
      ({ type, value, isIdentity }) =>
        `${isIdentity ? "=" : "?"}${type} ${value}`
    )
    .toSorted()

describe("lead.update", () => {
  test("a name and a kind: the version, and what other modules hear", async () => {
    const leadId = await find("1")
    const before = await leadOf(leadId)
    expect(
      await change(leadId, { name: " Jordan\n Sample ", kind: "person" })
    ).toEqual({ result: "saved", version: 2 })
    const after = await leadOf(leadId)
    expect(after).toEqual({
      ...before,
      name: "Jordan Sample",
      kind: "person",
      version: 2,
      changedAt: expect.any(Date),
    })
    expect(after?.changedAt).not.toEqual(before?.changedAt)
    // It is recognised by the new name, too.
    expect(await keysOfLead(leadId)).toEqual([
      "=domain larkhaven.example",
      "?name jordan sample",
      "?name larkhaven bakery",
    ])
  })

  test("what a source says later leaves the owner's name", async () => {
    const leadId = await find("1")
    await change(leadId, { name: "Mine" })
    await find("1", { seenAt: new Date(Date.UTC(2026, 6, 1)) })
    expect((await leadOf(leadId))?.name).toBe("Mine")
  })

  test("nothing new: nothing changes", async () => {
    const leadId = await find("1")
    const before = await leadOf(leadId)
    for (const patch of [
      {},
      { name: "Larkhaven Bakery", website: "larkhaven.example" },
      { kind: "business" as const },
    ])
      expect(await change(leadId, patch)).toEqual({
        result: "saved",
        version: 1,
      })
    expect(await leadOf(leadId)).toEqual(before)
  })

  test("changed on another device, or gone", async () => {
    const leadId = await find("1")
    await change(leadId, { name: "One" })
    await expect(change(leadId, { name: "Two" })).rejects.toMatchObject({
      code: "CONFLICT",
    })
    expect((await leadOf(leadId))?.name).toBe("One")
    await expect(
      change(newId<"Lead">(), { name: "Two" })
    ).rejects.toMatchObject({ code: "NOT_FOUND" })
  })

  test("no other lead changes with it", async () => {
    const other = await find("2", { website: "https://other.example" })
    const before = [await leadOf(other), await keysOfLead(other)]
    const leadId = await find("1")
    await change(leadId, { name: "Mine", website: "new.example" })
    expect([await leadOf(other), await keysOfLead(other)]).toEqual(before)
  })
})

describe("another website", () => {
  test("a source that finds it finds this lead", async () => {
    const leadId = await find("1")
    expect(await change(leadId, { website: "new.example" })).toEqual({
      result: "saved",
      version: 2,
    })
    expect((await leadOf(leadId))?.website).toBe("https://new.example/")
    expect(
      await find("2", { website: "http://www.new.example/a" }, board)
    ).toBe(leadId)
  })

  test("the one before only asks from now on", async () => {
    const leadId = await find("1")
    await change(leadId, { website: "new.example" })
    expect(await keysOfLead(leadId)).toEqual([
      "=domain new.example",
      "?domain larkhaven.example",
      "?name larkhaven bakery",
    ])
    // Its own item stays with it, and takes nothing back.
    const seenAt = new Date(Date.UTC(2026, 6, 1))
    expect(await find("1", { seenAt })).toBe(leadId)
    expect((await leadOf(leadId))?.website).toBe("https://new.example/")
    // Somebody else's now, perhaps.
    expect(await find("2", {}, board)).not.toBe(leadId)
  })

  test("and back again", async () => {
    const leadId = await find("1")
    await change(leadId, { website: "new.example" })
    await change(leadId, { website: "larkhaven.example" }, 2)
    expect(await keysOfLead(leadId)).toEqual([
      "=domain larkhaven.example",
      "?domain new.example",
      "?name larkhaven bakery",
    ])
  })

  test("another page of the same site is the same identity", async () => {
    const leadId = await find("1")
    await change(leadId, { website: "https://larkhaven.example/shop" })
    expect((await leadOf(leadId))?.website).toBe(
      "https://larkhaven.example/shop"
    )
    expect(await keysOfLead(leadId)).toEqual([
      "=domain larkhaven.example",
      "?name larkhaven bakery",
    ])
  })

  test("the first one: an account that is its identity stays one", async () => {
    const more = {
      website: undefined,
      profile: { network: "hacker-news", account: "jordansample" },
      facts: { type: "post" },
    }
    const leadId = await find("1", more, board)
    await change(leadId, { website: "new.example" })
    expect(await keysOfLead(leadId)).toEqual([
      "=domain new.example",
      "=profile hacker-news:jordansample",
      "?name larkhaven bakery",
    ])
    expect(await find("2", more, board)).toBe(leadId)
  })

  test("one that another lead has: that lead, and nothing changes", async () => {
    const other = await find("2", { website: "https://new.example" })
    const leadId = await find("1")
    const before = [await leadOf(leadId), await keysOfLead(leadId)]
    expect(
      await change(leadId, { name: "Mine", website: "new.example/shop" })
    ).toEqual({ result: "website-taken", leadId: other })
    expect([await leadOf(leadId), await keysOfLead(leadId)]).toEqual(before)
  })

  test("one that another lead only has as a hint is free", async () => {
    const more = { website: "https://new.example" }
    const other = await find("2", more)
    await change(other, { website: "moved.example" })
    const leadId = await find("1")
    expect(await change(leadId, { website: "new.example" })).toMatchObject({
      result: "saved",
    })
  })

  test("no site from before stays an identity, also one it didn't show", async () => {
    // Taken away, then its own item says another one.
    const wrong = await find("1", { website: "https://wrong.example" })
    await change(wrong, { website: null })
    const seenAt = new Date(Date.UTC(2026, 6, 1))
    await find("1", { website: "https://right.example", seenAt })
    await change(wrong, { website: "final.example" }, 2)
    expect(await keysOfLead(wrong)).toEqual([
      "=domain final.example",
      "?domain right.example",
      "?domain wrong.example",
      "?name larkhaven bakery",
    ])
    // A link many share, and only later a site of its own.
    const shared = await find("2", { website: "https://instagram.com" })
    await find("2", { website: "https://shown.example", seenAt })
    await change(shared, { website: "mine.example" })
    expect(
      await find("3", { website: "https://shown.example" }, board)
    ).not.toBe(shared)
  })

  test("another page of a site it wasn't recognised by: now it is", async () => {
    const leadId = await find("1")
    await db.update(leadKeys).set({ isIdentity: false })
    await change(leadId, { website: "https://larkhaven.example/shop" })
    expect(await keysOfLead(leadId)).toEqual([
      "=domain larkhaven.example",
      "?name larkhaven bakery",
    ])
  })

  test("another page of a site that is another lead's by now is saved", async () => {
    const leadId = await find("1")
    await db.update(leadKeys).set({ isIdentity: false })
    const other = await find("2", {}, board)
    const website = "https://larkhaven.example/shop"
    expect(await change(leadId, { website })).toMatchObject({ result: "saved" })
    expect((await leadOf(leadId))?.website).toBe(website)
    expect(await keysOfLead(other)).toContain("=domain larkhaven.example")
  })

  test("another lead's identity stays, also for a site both had", async () => {
    const leadId = await find("1")
    await change(leadId, { website: "new.example" })
    const other = await find("2", {}, board)
    await change(leadId, { website: "newer.example" }, 2)
    expect(await keysOfLead(other)).toContain("=domain larkhaven.example")
  })

  test.each(["larkhaven", "https://a:b@new.example", ""])(
    "%j isn't one, and its field says so",
    async (website) => {
      const leadId = await find("1")
      await expect(change(leadId, { website })).rejects.toMatchObject({
        data: { issues: [{ path: expect.arrayContaining(["website"]) }] },
      })
      expect((await leadOf(leadId))?.version).toBe(1)
    }
  )
})

describe("no website", () => {
  test("taken away it stays away, whatever a source says", async () => {
    const leadId = await find("1")
    await change(leadId, { website: null })
    await find("1", { seenAt: new Date(Date.UTC(2026, 6, 1)), title: "New" })
    expect(await leadOf(leadId)).toMatchObject({ website: null, version: 2 })
    expect(await keysOfLead(leadId)).toEqual([
      "?domain larkhaven.example",
      "?name larkhaven bakery",
    ])
    expect(await find("2", {}, board)).not.toBe(leadId)
  })

  test("until the owner gives one", async () => {
    const leadId = await find("1")
    await change(leadId, { website: null })
    await change(leadId, { website: "larkhaven.example" }, 2)
    expect(await find("2", {}, board)).toBe(leadId)
    expect((await leadOf(leadId))?.hasNoWebsite).toBe(false)
  })

  test("one that never had any: taken away is something new", async () => {
    const leadId = await find("1", { website: undefined })
    expect(await change(leadId, { website: null })).toEqual({
      result: "saved",
      version: 2,
    })
    const seenAt = new Date(Date.UTC(2026, 6, 1))
    await find("1", { seenAt })
    expect((await leadOf(leadId))?.website).toBeNull()
  })

  test("it is ours: other modules don't see the mark", async () => {
    const leadId = await find("1")
    await change(leadId, { website: null })
    await db.update(leads).set({ changedAt: new Date(0) })
    const { leads: changed } = await readLeadChanges(db, { cursor: null })
    expect(changed).toHaveLength(1)
    expect(changed[0]).not.toHaveProperty("hasNoWebsite")
  })
})

test("nobody but the owner", async () => {
  const leadId = await find("1")
  await expect(
    call(
      update,
      { leadId, patch: { name: "Mine" }, expectedVersion: 1 },
      { context: callOf({ db }) }
    )
  ).rejects.toMatchObject({ code: "UNAUTHORIZED" })
})

test("logged with the fields that changed, never with what is in them", async () => {
  const leadId = await find("1")
  const logs = captureLogs()
  await change(leadId, {
    name: "Marked name",
    kind: "business",
    website: "marked.example",
  })
  await change(leadId, { name: "Marked name" }, 2)
  const updated = logs.lines.filter(
    ({ event }) => event === "leads.lead.updated"
  )
  expect(updated).toHaveLength(1)
  logs.expectLogged("leads.lead.updated", {
    level: "info",
    leadId,
    fields: ["name", "website"],
  })
  expect(JSON.stringify(logs.lines)).not.toMatch(/marked/i)
})
