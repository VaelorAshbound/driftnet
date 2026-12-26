// The owner's own words about a lead (SPEC-leads L2). Each write locks the
// lead first: nobody deletes it meanwhile, and two devices come one by one.
import { and, count, desc, eq, isNull, sql } from "void/db"
import { log, timedQuery } from "#/modules/foundation"
import type { LeadId, LeadNote, NoteId } from "../contract.ts"
import type { Database, Queries } from "../db.ts"
import { CameSecond, hasMovedOn, lockLead, onceMoreIfSecond } from "../lock.ts"
import { leadNotes, leads } from "../schema.ts"

export const MOST_NOTES = 100
const UNDO_MS = 24 * 60 * 60 * 1000

export type NoteSaved =
  | { ok: true; version: number }
  | { ok: false; reason: "NOT_FOUND" | "CONFLICT" | "TOO_MANY" }
export type NoteRemoved =
  | { ok: true; changed: boolean }
  | { ok: false; reason: "NOT_FOUND" | "TOO_MANY" }

/** Version 0 is a new one, with an id from the form. Sent again with the same
 *  text it is saved already. */
export async function saveNote(
  db: Database,
  note: {
    leadId: LeadId
    noteId: NoteId
    text: string
    expectedVersion: number
  }
): Promise<NoteSaved> {
  const { writtenOn: leadId, ...saved } = await onceMoreIfSecond(
    db,
    "leads.save-note",
    (tx) => saveOnce(tx, note)
  )
  if (leadId) log.info("leads.note.saved", { leadId, noteId: note.noteId })
  return saved
}

async function saveOnce(
  tx: Queries,
  { leadId, noteId, text, expectedVersion }: Parameters<typeof saveNote>[1]
): Promise<NoteSaved & { writtenOn?: LeadId }> {
  const lead = await lockLead(tx, leadId)
  if (!lead) return { ok: false, reason: "NOT_FOUND" }
  const [note] = await tx
    .select()
    .from(leadNotes)
    .where(eq(leadNotes.id, noteId))
  if (!note) {
    // There was one: it is gone for good.
    if (expectedVersion > 0) return { ok: false, reason: "NOT_FOUND" }
    if (await isFull(tx, lead.id)) return { ok: false, reason: "TOO_MANY" }
    await insertNote(tx, lead.id, { noteId, text })
    return { ok: true, version: 1, writtenOn: lead.id }
  }
  if (note.leadId !== lead.id) return { ok: false, reason: "NOT_FOUND" }
  if (note.removedAt) return { ok: false, reason: "CONFLICT" }
  if (note.text === text) return { ok: true, version: note.version }
  if (note.version !== expectedVersion) return { ok: false, reason: "CONFLICT" }
  const version = note.version + 1
  await tx
    .update(leadNotes)
    .set({ text, version, updatedAt: sql`now()` })
    .where(eq(leadNotes.id, noteId))
  return { ok: true, version, writtenOn: lead.id }
}

/** Only for a lead that is locked, and not full. */
export const insertNote = (
  tx: Queries,
  leadId: LeadId,
  { noteId, text }: { noteId: NoteId; text: string }
) =>
  tx.insert(leadNotes).values({ id: noteId, leadId, cameWithId: leadId, text })

/** The page shows them all, so there is a most. Two joined leads can have
 *  more together, and keep them. */
export async function isFull(tx: Queries, leadId: LeadId): Promise<boolean> {
  const [row] = await tx
    .select({ notes: count() })
    .from(leadNotes)
    .where(and(eq(leadNotes.leadId, leadId), isNull(leadNotes.removedAt)))
  return row !== undefined && row.notes >= MOST_NOTES
}

/** Removed it stays for a day, for an undo. */
export async function removeNote(
  db: Database,
  { noteId, isRemoved }: { noteId: NoteId; isRemoved: boolean }
): Promise<NoteRemoved> {
  const { leadId, ...removed } = await onceMoreIfSecond(
    db,
    "leads.remove-note",
    (tx) => removeOnce(tx, noteId, isRemoved)
  )
  if (removed.ok && removed.changed)
    log.info("leads.note.removed", { leadId, noteId, isRemoved })
  return removed
}

async function removeOnce(
  tx: Queries,
  noteId: NoteId,
  isRemoved: boolean
): Promise<NoteRemoved & { leadId?: LeadId }> {
  // The lead before the note, as saving does, or the two could wait for each
  // other.
  const [lead] = await tx
    .select({ hasMovedOn: hasMovedOn(tx) })
    .from(leadNotes)
    .innerJoin(leads, eq(leads.id, leadNotes.leadId))
    .where(eq(leadNotes.id, noteId))
    .for("update", { of: leads })
  if (lead?.hasMovedOn) throw new CameSecond()
  const [note] = await tx
    .select({ leadId: leadNotes.leadId, removedAt: leadNotes.removedAt })
    .from(leadNotes)
    .where(eq(leadNotes.id, noteId))
  if (!lead || !note) return { ok: false, reason: "NOT_FOUND" }
  if (isRemoved === (note.removedAt !== null))
    return { ok: true, changed: false }
  if (note.removedAt && note.removedAt.getTime() < Date.now() - UNDO_MS)
    return { ok: false, reason: "NOT_FOUND" }
  if (!isRemoved && (await isFull(tx, note.leadId)))
    return { ok: false, reason: "TOO_MANY" }
  await tx
    .update(leadNotes)
    .set({ removedAt: isRemoved ? sql`now()` : null })
    .where(eq(leadNotes.id, noteId))
  return { ok: true, changed: true, leadId: note.leadId }
}

/** Newest first. */
export const readNotes = (db: Queries, leadId: LeadId): Promise<LeadNote[]> =>
  timedQuery("leads.read-notes", () =>
    db
      .select({
        noteId: leadNotes.id,
        text: leadNotes.text,
        version: leadNotes.version,
        createdAt: leadNotes.createdAt,
        updatedAt: leadNotes.updatedAt,
      })
      .from(leadNotes)
      .where(and(eq(leadNotes.leadId, leadId), isNull(leadNotes.removedAt)))
      .orderBy(desc(leadNotes.createdAt), desc(leadNotes.id))
  )
