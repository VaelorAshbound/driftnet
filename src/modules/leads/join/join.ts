// Two leads are one (SPEC-leads, "Who is who"). The older one stays and gets
// what the other has; the other keeps its row, as it was.
import { eq, inArray, or } from "void/db"
import { log } from "#/modules/foundation"
import { changedNow } from "../changed.ts"
import type { LeadId, LeadStatus } from "../contract.ts"
import type { Database, Queries } from "../db.ts"
import {
  lockBoth,
  lockJoined,
  onceMoreIfSecond,
  type StoredLead,
} from "../lock.ts"
import {
  leadEvents,
  leadJoins,
  leadKeys,
  leadNotes,
  leadNotSame,
  leads,
  leadSightings,
} from "../schema.ts"
import { merge, type Shared } from "./merge.ts"

export type Joined =
  | { ok: true; leadId: LeadId; version: number }
  | { ok: false; reason: "NOT_FOUND" }

export async function joinLeads(
  db: Database,
  { leadId, otherId }: { leadId: LeadId; otherId: LeadId }
): Promise<Joined> {
  const { joinedId, ...answer } = await onceMoreIfSecond(
    db,
    "leads.join",
    async (tx): Promise<Joined & { joinedId?: LeadId }> => {
      const [one, two] = await lockBoth(tx, leadId, otherId)
      if (!one) return { ok: false, reason: "NOT_FOUND" }
      if (!two) return { ok: true, leadId: one.id, version: one.version }
      const [stays, joined] = isOlder(one, two) ? [one, two] : [two, one]
      const version = await join(tx, stays, joined)
      return { ok: true, leadId: stays.id, version, joinedId: joined.id }
    }
  )
  if (answer.ok && joinedId)
    log.info("leads.lead.joined", { leadId: answer.leadId, joinedId })
  return answer
}

const isOlder = (one: StoredLead, two: StoredLead) =>
  Number(one.createdAt) === Number(two.createdAt)
    ? one.id < two.id
    : one.createdAt < two.createdAt

const isLeaving = (status: LeadStatus) =>
  status === "new" || status === "dismissed"

const later = <T extends Date | null>(one: T, two: T): T =>
  (one ?? 0) > (two ?? 0) ? one : two

async function join(tx: Queries, stays: StoredLead, joined: StoredLead) {
  await lockJoined(tx, joined.id)
  // Newer than what any screen has of either.
  const version = Math.max(stays.version, joined.version) + 1
  await tx
    .insert(leadJoins)
    .values({ ...sharedOf(stays), leadId: joined.id, intoId: stays.id })
  const shared = merge(sharedOf(stays), sharedOf(joined))
  await tx
    .update(leads)
    .set({
      ...shared,
      // Its days count from the later ones (forget/leaves.ts).
      lastSeenAt: later(stays.lastSeenAt, joined.lastSeenAt),
      // Theirs only when both can leave by themselves, for the same reason.
      ...(isLeaving(shared.status) &&
        shared.status === joined.status && {
          statusAt: later(stays.statusAt, joined.statusAt),
        }),
      takenApartAt: later(stays.takenApartAt, joined.takenApartAt),
      version,
      changedAt: changedNow,
    })
    .where(eq(leads.id, stays.id))
  // With those that were joined into it before.
  await tx
    .update(leads)
    .set({ mergedIntoId: stays.id })
    .where(or(eq(leads.id, joined.id), eq(leads.mergedIntoId, joined.id)))
  await moveRows(tx, stays.id, "leadId", [joined.id])
  return version
}

/** What two leads can both have, of a lead or of what it had before. */
export const sharedOf = (row: Shared): Shared => ({
  status: row.status,
  contactedAt: row.contactedAt,
  contactedBy: row.contactedBy,
  website: row.website,
  hasNoWebsite: row.hasNoWebsite,
  category: row.category,
  country: row.country,
})

/** Everything these leads have, or came with, is of this one from now on. */
export async function moveRows(
  tx: Queries,
  leadId: LeadId,
  by: "leadId" | "cameWithId",
  ids: LeadId[]
) {
  const to = { leadId }
  await tx.update(leadKeys).set(to).where(inArray(leadKeys[by], ids))
  await tx.update(leadSightings).set(to).where(inArray(leadSightings[by], ids))
  await tx.update(leadNotes).set(to).where(inArray(leadNotes[by], ids))
  await tx.update(leadEvents).set(to).where(inArray(leadEvents[by], ids))
  await tx.update(leadNotSame).set(to).where(inArray(leadNotSame[by], ids))
  const other = by === "leadId" ? "otherId" : "otherCameWithId"
  await tx
    .update(leadNotSame)
    .set({ otherId: leadId })
    .where(inArray(leadNotSame[other], ids))
}
