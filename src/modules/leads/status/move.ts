import { eq } from "void/db"
import { log, type ModuleId, timedQuery } from "#/modules/foundation"
import { changedNow } from "../changed.ts"
import type { Database, Queries } from "../db.ts"
import { leadEvents, type LeadId, leads, type LeadStatus } from "../schema.ts"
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
const TITLES: Record<ModuleStatus, string> = {
  contacted: "Contacted",
  talking: "Talking",
  won: "Won",
  lost: "Lost",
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
  const [lead] = await tx
    .select()
    .from(leads)
    .where(eq(leads.id, leadId))
    .for("update")
  if (!lead) return { moved: { ok: false, reason: "NOT_FOUND" } }
  const from = lead.status
  const move = moduleMove(from, to)
  if (move === "dismissed") {
    return { from, moved: { ok: false, reason: "DISMISSED" } }
  }
  const contact = contactAfter(lead, { to, by, at })
  if (move === "stays") {
    // What the owner had set by hand is now sure.
    if (contact.contactedBy !== lead.contactedBy) {
      await tx.update(leads).set(contact).where(eq(leads.id, leadId))
    }
    return { from, moved: { ok: true, changed: false, status: from } }
  }
  const version = lead.version + 1
  await tx
    .update(leads)
    .set({ ...contact, status: to, version, changedAt: changedNow })
    .where(eq(leads.id, leadId))
  await tx.insert(leadEvents).values({
    leadId,
    calledWithId: leadId,
    cameWithId: leadId,
    type: "leads.moved",
    // Each move has a version of its own.
    key: `${version}`,
    at,
    title: TITLES[to],
  })
  return { from, moved: { ok: true, changed: true, status: to } }
}
