// Who may move a lead, and what that means for "contacted" (SPEC-leads,
// "Status"). Pure: every pair is tried in a test.
import type { ModuleId } from "#/modules/foundation"
import type { LeadStatus } from "../schema.ts"

export type ModuleStatus = "contacted" | "talking" | "won" | "lost"

/** How far a lead is. Won and lost are both the end. */
const STEP: Record<LeadStatus, number> = {
  dismissed: 0,
  new: 0,
  saved: 0,
  contacted: 1,
  talking: 2,
  won: 3,
  lost: 3,
}

/** A first message went out, at least. */
export const isContacted = (status: LeadStatus) => STEP[status] > 0

/** What a module's move does. Only the owner takes a lead back, or picks up a
 *  dismissed one. */
export function moduleMove(
  from: LeadStatus,
  to: ModuleStatus
): "moves" | "stays" | "dismissed" {
  if (from === "dismissed") return "dismissed"
  // They wrote again.
  if (from === "lost" && to === "talking") return "moves"
  return STEP[to] > STEP[from] ? "moves" : "stays"
}

export type Contact = {
  contactedAt: Date | null
  contactedBy: ModuleId | "owner" | null
}

/** Whoever got a message counts as contacted, whatever the status says: what a
 *  module set stays. What the owner set goes when they take the lead back. */
export function contactAfter(
  before: Contact,
  move: { to: LeadStatus; by: ModuleId | "owner"; at: Date }
): Contact {
  const { to, by, at } = move
  if (isContacted(to)) {
    const isSure = before.contactedBy !== null && before.contactedBy !== "owner"
    return {
      contactedAt: before.contactedAt ?? at,
      contactedBy: isSure ? before.contactedBy : by,
    }
  }
  const isWrongTap = before.contactedBy === "owner" && to !== "dismissed"
  return isWrongTap ? { contactedAt: null, contactedBy: null } : before
}
