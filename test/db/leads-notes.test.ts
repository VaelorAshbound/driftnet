import { drizzle } from "drizzle-orm/node-postgres"
import { eq } from "drizzle-orm"
import pg from "pg"
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  test,
} from "vite-plus/test"
import { newId } from "#/lib/ids.ts"
import type { LeadId } from "#/modules/leads"
import { removeNote, saveNote } from "../../src/modules/leads/notes/notes.ts"
import { leadNotes, leads } from "../../src/modules/leads/schema.ts"

// DN-74 acceptance, where the races are real, as the app role. The rest is in
// src/modules/leads/notes/.
// Each waits for those before it: enough for a race, and not a long wait.
const RIVALS = 4
const pool = new pg.Pool({
  connectionString: process.env.TEST_DATABASE_URL,
  max: RIVALS,
  idleTimeoutMillis: 0,
})
const db = drizzle({ client: pool })
const NOW = new Date("2026-12-01")

beforeAll(async () => {
  const all = Array.from({ length: RIVALS }, () => pool.connect())
  for (const client of await Promise.all(all)) client.release()
})
afterAll(() => pool.end())

let leadId: LeadId
beforeEach(async () => {
  leadId = newId<"Lead">()
  await db.insert(leads).values({
    id: leadId,
    kind: "business",
    name: "Larkhaven Bakery",
    lastSeenAt: NOW,
    changedAt: NOW,
  })
})
afterEach(() => db.delete(leads).where(eq(leads.id, leadId)))

const atOnce = <T>(one: (i: number) => Promise<T>) =>
  Promise.all(Array.from({ length: RIVALS }, (_, i) => one(i)))
const notes = () =>
  db.select().from(leadNotes).where(eq(leadNotes.leadId, leadId))

test("one note from many calls: it is one", async () => {
  const note = { leadId, noteId: newId<"Note">(), text: "One" }
  const answers = await atOnce(() =>
    saveNote(db, { ...note, expectedVersion: 0 })
  )
  expect(answers).toEqual(answers.map(() => ({ ok: true, version: 1 })))
  expect(await notes()).toHaveLength(1)
})

test("changed on many devices at once: one is first, the others hear it", async () => {
  const note = { leadId, noteId: newId<"Note">() }
  await saveNote(db, { ...note, text: "One", expectedVersion: 0 })
  const answers = await atOnce((i) =>
    saveNote(db, { ...note, text: `From ${i}`, expectedVersion: 1 })
  )
  const winner = answers.findIndex(({ ok }) => ok)
  expect(answers.filter(({ ok }) => ok)).toEqual([{ ok: true, version: 2 }])
  expect(await notes()).toMatchObject([{ text: `From ${winner}`, version: 2 }])
})

test("two places left, and four who want one", async () => {
  await db.insert(leadNotes).values(
    Array.from({ length: 98 }, (_, i) => ({
      leadId,
      cameWithId: leadId,
      text: `Note ${i}`,
    }))
  )
  const answers = await atOnce((i) =>
    saveNote(db, {
      leadId,
      noteId: newId<"Note">(),
      text: `New ${i}`,
      expectedVersion: 0,
    })
  )
  expect(answers.filter(({ ok }) => ok)).toHaveLength(2)
  expect(await notes()).toHaveLength(100)
})

test("removed from many devices: once", async () => {
  const noteId = newId<"Note">()
  await saveNote(db, { leadId, noteId, text: "One", expectedVersion: 0 })
  const answers = await atOnce(() =>
    removeNote(db, { noteId, isRemoved: true })
  )
  expect(answers.filter((one) => one.ok && one.changed)).toHaveLength(1)
})
