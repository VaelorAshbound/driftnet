import { eq } from "void/db"
import { log, type ModuleId, timedQuery } from "#/modules/foundation"
import { changedNow } from "../changed.ts"
import type { LeadId, LeadStatus } from "../contract.ts"
import type { Database, Queries } from "../db.ts"
import { leadEvents, leads } from "../schema.ts"
import { contactAfter, moduleMove, type ModuleStatus } from "./moves.ts"

export type LeadMove = {
  leadId: LeadId
  to: ModuleStatus
  by: ModuleId
  /** When it happened. */
  at: Date
}
export type Moved =
  | { ok: true; changed: boolean; status: LeadStatus }
  | { ok: false; reason: "NOT_FOUND" | "DISMISSED" }

/** What the timeline says. */
const TITLES: Record<LeadStatus, string> = {
  new: "New",
  saved: "Saved",
  contacted: "Contacted",
  talking: "Talking",
  won: "Won",
  lost: "Lost",
  dismissed: "Dismissed",
}

/** Forward only, and safe to send again. Who is about to write to a lead asks
 *  here first and writes only on `ok`: a dismissal in the same moment comes
 *  before, and nothing goes out, or after. */
export async function moveLead(db: Database, move: LeadMove): Promise<Moved> {
  const { leadId, to, by } = move
  const { from, moved } = await timedQuery("leads.move", () =>
    db.transaction((tx) => moveOnce(tx, move))
  )
  if (!moved.ok) {
    log.warn("leads.move.refused", { leadId, by, reason: moved.reason })
  } else if (moved.changed) {
    log.info("leads.lead.moved", { leadId, from, to, by })
  }
  return moved
}

async function moveOnce(
  tx: Queries,
  { leadId, to, by, at }: LeadMove
): Promise<{ from?: LeadStatus; moved: Moved }> {
  const lead = await lockLead(tx, leadId)
  if (!lead) return { moved: { ok: false, reason: "NOT_FOUND" } }
  const from = lead.status
  const move = moduleMove(from, to)
  if (move === "dismissed") {
    return { from, moved: { ok: false, reason: "DISMISSED" } }
  }
  if (move === "stays") {
    // What the owner had set by hand is now sure.
    const contact = contactAfter(lead, { to, by, at })
    if (contact.contactedBy !== lead.contactedBy) {
      await tx.update(leads).set(contact).where(eq(leads.id, leadId))
    }
    return { from, moved: { ok: true, changed: false, status: from } }
  }
  await saveMove(tx, lead, { to, by, at })
  return { from, moved: { ok: true, changed: true, status: to } }
}

export type StatusSet =
  | { ok: true; version: number }
  | { ok: false; reason: "NOT_FOUND" | "CONFLICT" }

/** The owner's own: anywhere, from what they saw. */
export async function setStatus(
  db: Database,
  move: { leadId: LeadId; status: LeadStatus; expectedVersion: number }
): Promise<StatusSet> {
  const { leadId, status: to, expectedVersion } = move
  const by = "owner"
  const { from, set } = await timedQuery("leads.set-status", () =>
    db.transaction(
      async (tx): Promise<{ from?: LeadStatus; set: StatusSet }> => {
        const lead = await lockLead(tx, leadId)
        if (!lead) return { set: { ok: false, reason: "NOT_FOUND" } }
        const { status, version } = lead
        if (version !== expectedVersion)
          return { set: { ok: false, reason: "CONFLICT" } }
        if (status === to) return { set: { ok: true, version } }
        const next = await saveMove(tx, lead, { to, by, at: new Date() })
        return { from: status, set: { ok: true, version: next } }
      }
    )
  )
  if (from) log.info("leads.lead.moved", { leadId, from, to, by })
  return set
}

type StoredLead = typeof leads.$inferSelect

/** Until the transaction ends nobody else changes it. */
export async function lockLead(
  tx: Queries,
  leadId: LeadId
): Promise<StoredLead | undefined> {
  const [lead] = await tx
    .select()
    .from(leads)
    .where(eq(leads.id, leadId))
    .for("update")
  return lead
}

/** The new status and its line in the timeline; the new version. */
export async function saveMove(
  tx: Queries,
  lead: StoredLead,
  move: { to: LeadStatus; by: ModuleId | "owner"; at: Date }
): Promise<number> {
  const { to, at } = move
  const version = lead.version + 1
  await tx
    .update(leads)
    .set({
      ...contactAfter(lead, move),
      status: to,
      version,
      changedAt: changedNow,
    })
    .where(eq(leads.id, lead.id))
  await tx.insert(leadEvents).values({
    leadId: lead.id,
    calledWithId: lead.id,
    cameWithId: lead.id,
    type: "leads.moved",
    // Each move has a version of its own.
    key: `${version}`,
    at,
    title: TITLES[to],
  })
  return version
}
