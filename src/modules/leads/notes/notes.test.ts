import { call } from "@orpc/server"
import type { PgliteDatabase } from "drizzle-orm/pglite"
import { eq } from "drizzle-orm"
import { beforeEach, describe, expect, test } from "vite-plus/test"
import { newId } from "#/lib/ids.ts"
import { BY_HAND } from "#/modules/leads"
import { callOf, ownersCall } from "../../../../test/support/context.ts"
import { freshDatabase } from "../../../../test/support/database.ts"
import { taken } from "../../../../test/support/leads.ts"
import { captureLogs } from "../../../../test/support/logs.ts"
import { leadsRouter } from "../api/router.ts"
import type { LeadId, NoteId } from "../contract.ts"
import { leadNotes, leads, leadSightings } from "../schema.ts"

const router = leadsRouter({
  sources: [BY_HAND],
  hashKey: () => "made up",
})
const HOUR = 60 * 60 * 1000

let db: PgliteDatabase
let leadId: LeadId
beforeEach(async () => {
  db = await freshDatabase()
  ;({ leadId } = await add({ name: "Larkhaven" }))
})
const owner = () => ({ context: ownersCall({ db }) })
const add = (entry: { name?: string; website?: string; note?: string }) =>
  taken(call(router.lead.add, { entryId: newId<"Entry">(), ...entry }, owner()))
const save = (
  text: string,
  { noteId = newId<"Note">(), expectedVersion = 0, of = leadId } = {}
) =>
  call(router.note.save, { leadId: of, noteId, text, expectedVersion }, owner())
const remove = (noteId: NoteId, isRemoved = true) =>
  call(router.note.remove, { noteId, isRemoved }, owner())
const notesOf = async (id = leadId) =>
  (await call(router.lead.get, { leadId: id }, owner())).notes
const textsOf = async (id = leadId) =>
  (await notesOf(id)).map(({ text }) => text)
/** So many, as if they had been there. */
const fill = (many: number) =>
  db.insert(leadNotes).values(
    Array.from({ length: many }, (_, i) => ({
      leadId,
      cameWithId: leadId,
      text: `Note ${i}`,
    }))
  )
const TOO_MANY = {
  code: "VALIDATION_FAILED",
  data: { issues: [{ message: "A lead has room for 100 notes." }] },
}

describe("note.save", () => {
  test("a new one, on the lead's page, the newest first", async () => {
    const noteId = newId<"Note">()
    expect(await save("Called them.\nTuesday", { noteId })).toEqual({
      version: 1,
    })
    await save("Second")
    expect(await notesOf()).toEqual([
      expect.objectContaining({ text: "Second" }),
      {
        noteId,
        text: "Called them.\nTuesday",
        version: 1,
        createdAt: expect.any(Date),
        updatedAt: expect.any(Date),
      },
    ])
  })

  test("sent twice it is one", async () => {
    const noteId = newId<"Note">()
    await save("One", { noteId })
    expect(await save("One", { noteId })).toEqual({ version: 1 })
    expect(await textsOf()).toEqual(["One"])
  })

  test("changed: the next version, in its place", async () => {
    const noteId = newId<"Note">()
    await save("One", { noteId })
    await save("Two")
    const change = { noteId, expectedVersion: 1 }
    expect(await save("One, changed", change)).toEqual({ version: 2 })
    expect(await save("One, changed", change)).toEqual({ version: 2 })
    expect(await textsOf()).toEqual(["Two", "One, changed"])
    const [, note] = await notesOf()
    expect(note?.updatedAt.getTime()).toBeGreaterThanOrEqual(
      note?.createdAt.getTime() ?? Number.NaN
    )
  })

  test("changed on two devices: the second hears it, and nothing is lost", async () => {
    const noteId = newId<"Note">()
    await save("One", { noteId })
    await save("From the phone", { noteId, expectedVersion: 1 })
    for (const expectedVersion of [0, 1])
      await expect(
        save("From the laptop", { noteId, expectedVersion })
      ).rejects.toMatchObject({ code: "CONFLICT" })
    expect(await textsOf()).toEqual(["From the phone"])
  })

  test("one that was removed meanwhile", async () => {
    const noteId = newId<"Note">()
    await save("One", { noteId })
    await remove(noteId)
    await expect(
      save("Changed", { noteId, expectedVersion: 1 })
    ).rejects.toMatchObject({ code: "CONFLICT" })
    expect(await textsOf()).toEqual([])
  })

  test("no such lead, no such note, or another lead's", async () => {
    const other = await add({ name: "Another" })
    const noteId = newId<"Note">()
    await save("One", { noteId })
    const gone = { code: "NOT_FOUND" }
    await expect(save("x", { of: newId<"Lead">() })).rejects.toMatchObject(gone)
    await expect(save("x", { expectedVersion: 1 })).rejects.toMatchObject(gone)
    await expect(
      save("x", { noteId, expectedVersion: 1, of: other.leadId })
    ).rejects.toMatchObject(gone)
    expect(await textsOf()).toEqual(["One"])
  })

  test("the 101st is refused, and a change of the hundred isn't", async () => {
    await fill(99)
    const noteId = newId<"Note">()
    await save("The hundredth", { noteId })
    await expect(save("One more")).rejects.toMatchObject(TOO_MANY)
    await save("Changed", { noteId, expectedVersion: 1 })
    expect(await textsOf()).toHaveLength(100)
    // A removed one makes room.
    await remove(noteId)
    await save("In its place")
    // Another lead has its own hundred.
    const other = await add({ name: "Another" })
    await save("Its first", { of: other.leadId })
  })

  test.each([
    ["nothing", " \n ", "Write something first."],
    ["what nobody sees", "\u200b", "Write something first."],
    ["over 5,000", "a".repeat(5001), "At most 5,000 characters."],
  ])("%s is refused in plain words", async (_, text, message) => {
    await expect(save(text)).rejects.toMatchObject({
      cause: { issues: [{ path: ["text"], message }] },
    })
  })

  test("5,000 fit, and what Postgres can't keep is left out", async () => {
    await save("a".repeat(5000))
    await save(" a\0b\r\nc\td\u0007 ")
    expect((await textsOf())[0]).toBe("ab\nc\td")
  })
})

describe("note.remove", () => {
  test("gone from the page, and back with an undo", async () => {
    const noteId = newId<"Note">()
    await save("One", { noteId })
    expect(await remove(noteId)).toEqual({ changed: true })
    expect(await remove(noteId)).toEqual({ changed: false })
    expect(await textsOf()).toEqual([])
    expect(await remove(noteId, false)).toEqual({ changed: true })
    expect(await remove(noteId, false)).toEqual({ changed: false })
    expect(await notesOf()).toMatchObject([{ text: "One", version: 1 }])
  })

  test("saved again while it is removed: refused, not lost", async () => {
    const noteId = newId<"Note">()
    await save("One", { noteId })
    await remove(noteId)
    await expect(save("One", { noteId })).rejects.toMatchObject({
      code: "CONFLICT",
    })
  })

  test("no other note goes with it", async () => {
    const noteId = newId<"Note">()
    await save("Before")
    await save("One", { noteId })
    await remove(noteId)
    expect(await textsOf()).toEqual(["Before"])
  })

  test.each([
    [23, true],
    [25, false],
  ])("after %i hours an undo works: %s", async (hours, works) => {
    const noteId = newId<"Note">()
    await save("One", { noteId })
    const removedAt = new Date(Date.now() - hours * HOUR)
    await db.update(leadNotes).set({ removedAt })
    const undone = await remove(noteId, false).then(
      ({ changed }) => changed,
      (error: { code: string }) => error.code
    )
    expect(undone).toBe(works || "NOT_FOUND")
  })

  test("an undo that would make 101 is refused", async () => {
    const noteId = newId<"Note">()
    await save("One", { noteId })
    await remove(noteId)
    await fill(100)
    await expect(remove(noteId, false)).rejects.toMatchObject(TOO_MANY)
  })

  test("one that isn't there", async () => {
    await expect(remove(newId<"Note">())).rejects.toMatchObject({
      code: "NOT_FOUND",
    })
  })
})

describe("a note with a lead that is added", () => {
  test("is there from the start, and once", async () => {
    const entry = {
      entryId: newId<"Entry">(),
      website: "larkhaven.example",
      note: "Met them on Tuesday",
    }
    const added = await taken(call(router.lead.add, entry, owner()))
    expect(await call(router.lead.add, entry, owner())).toEqual(added)
    expect(await textsOf(added.leadId)).toEqual(["Met them on Tuesday"])
    await expect(
      call(router.lead.add, { ...entry, note: "Another" }, owner())
    ).rejects.toMatchObject({ code: "IDEMPOTENCY_KEY_REUSED" })
  })

  test("goes to the lead that was there already", async () => {
    const website = "larkhaven.example"
    const first = await add({ website, note: "One" })
    expect(await add({ website, note: "Two" })).toEqual({
      result: "known",
      leadId: first.leadId,
    })
    expect(await textsOf(first.leadId)).toEqual(["Two", "One"])
  })

  test("is refused as the 101st, with all of the entry", async () => {
    const website = "larkhaven.example"
    ;({ leadId } = await add({ website }))
    await fill(100)
    const entry = { entryId: newId<"Entry">(), website, note: "One more" }
    await expect(call(router.lead.add, entry, owner())).rejects.toMatchObject(
      TOO_MANY
    )
    const mine = eq(leadSightings.itemId, entry.entryId)
    expect(await db.$count(leadSightings, mine)).toBe(0)
    // Without the note the same form can be sent.
    const { entryId } = entry
    expect(
      await call(router.lead.add, { entryId, website }, owner())
    ).toMatchObject({ result: "known" })
  })
})

test("a lead's notes go with it", async () => {
  await save("One")
  await db.delete(leads).where(eq(leads.id, leadId))
  expect(await db.$count(leadNotes)).toBe(0)
})

test("nobody but the owner", async () => {
  const noteId = newId<"Note">()
  const stranger = { context: callOf({ db }) }
  const no = { code: "UNAUTHORIZED" }
  await expect(
    call(
      router.note.save,
      { leadId, noteId, text: "x", expectedVersion: 0 },
      stranger
    )
  ).rejects.toMatchObject(no)
  await expect(
    call(router.note.remove, { noteId, isRemoved: true }, stranger)
  ).rejects.toMatchObject(no)
})

test("logged with ids only, and once", async () => {
  const noteId = newId<"Note">()
  const logs = captureLogs()
  await save("Marked words", { noteId })
  await save("Marked words", { noteId })
  await remove(noteId)
  await remove(noteId)
  await add({ name: "Marked name", note: "Marked words" })
  const events = logs.lines.map(({ event }) => event)
  expect(events.filter((event) => event === "leads.note.saved")).toHaveLength(2)
  expect(events.filter((event) => event === "leads.note.removed")).toHaveLength(
    1
  )
  logs.expectLogged("leads.note.saved", { level: "info", leadId, noteId })
  logs.expectLogged("leads.note.removed", {
    level: "info",
    leadId,
    noteId,
    isRemoved: true,
  })
  expect(JSON.stringify(logs.lines)).not.toMatch(/marked/i)
})
