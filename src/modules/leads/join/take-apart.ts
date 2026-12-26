// Two were joined by mistake (SPEC-leads, "Who is who"). Each gets back what
// it came with, and keeps what came to it since.
import { and, desc, eq, inArray, max, sql } from "void/db"
import { log } from "#/modules/foundation"
import { changedNow } from "../changed.ts"
import type { LeadId } from "../contract.ts"
import type { Database, Queries } from "../db.ts"
import { siteKey, type SiteKey } from "../identity/website.ts"
import { lockLead, onceMoreIfSecond, type StoredLead } from "../lock.ts"
import { isKey, makeIdentity } from "../record/update.ts"
import {
  leadJoins,
  leadKeys,
  leadNotSame,
  leads,
  leadSightings,
} from "../schema.ts"
import { moveRows, sharedOf } from "./join.ts"
import { type Family, type Join, merge, type Shared, takeOut } from "./merge.ts"

export type TakenApart =
  | { ok: true; changed: boolean }
  | { ok: false; reason: "NOT_FOUND" }

export async function takeApart(
  db: Database,
  joinedId: LeadId
): Promise<TakenApart> {
  const { leadId, ...answer } = await onceMoreIfSecond(
    db,
    "leads.take-apart",
    (tx) => apart(tx, joinedId)
  )
  if (leadId) log.info("leads.lead.taken-apart", { leadId, joinedId })
  return answer
}

async function apart(
  tx: Queries,
  joinedId: LeadId
): Promise<TakenApart & { leadId?: LeadId }> {
  const stays = await lockLead(tx, joinedId)
  if (!stays) return { ok: false, reason: "NOT_FOUND" }
  const { rows, family } = await readFamily(tx, stays)
  const joined = rows.find(({ id }) => id === joinedId)
  if (!joined || joined === stays) return { ok: true, changed: false }

  // What it went into, up to the one that stayed; and what went into it.
  const path = pathOf(family.joins, joinedId)
  const goes = withAllIn(family.joins, joinedId)
  await moveRows(tx, joinedId, "cameWithId", goes)
  await tx
    .update(leads)
    .set({ mergedIntoId: joinedId })
    .where(inArray(leads.id, goes.slice(1)))
  const after = takeOut(family, joinedId)
  await tx.delete(leadJoins).where(eq(leadJoins.leadId, joinedId))
  for (const { leadId, before } of after.joins)
    await tx.update(leadJoins).set(before).where(eq(leadJoins.leadId, leadId))
  // Those in between had things of it too, for when they are taken out.
  for (const id of path.slice(1, -1))
    await tx.update(leads).set(fieldsOf(after, id)).where(eq(leads.id, id))

  // Newer than what any screen has of either.
  const version = Math.max(stays.version, joined.version) + 1
  const now = fieldsOf(after, stays.id)
  const isTheirs = await cameWith(tx, goes, now.website)
  await free(tx, stays.id, version, {
    ...now,
    ...(isTheirs && siteBefore(family, after, path)),
  })
  await free(tx, joinedId, version, fieldsOf(after, joinedId))
  await refuseAll(tx, stays.id, path)
  return { ok: true, changed: true, leadId: stays.id }
}

async function readFamily(tx: Queries, stays: StoredLead) {
  const joined = await tx
    .select()
    .from(leads)
    .where(eq(leads.mergedIntoId, stays.id))
  const rows = [stays, ...joined]
  const joins = await tx
    .select()
    .from(leadJoins)
    .where(
      inArray(
        leadJoins.leadId,
        rows.map(({ id }) => id)
      )
    )
    .orderBy(leadJoins.joinedAt, leadJoins.leadId)
  const family: Family = {
    joins: joins.map((join) => ({
      leadId: join.leadId,
      intoId: join.intoId,
      before: sharedOf(join),
      since: { contactedAt: join.sinceAt, contactedBy: join.sinceBy },
    })),
    leads: new Map(rows.map((row) => [row.id, sharedOf(row)])),
  }
  return { rows, family }
}

function fieldsOf({ leads: all }: Family, id: LeadId): Shared {
  const fields = all.get(id)
  if (!fields) throw new Error("a joined lead without its row")
  return fields
}

/** This one, what it went into, and so on: the last one is the one that
 *  stayed. */
function pathOf(joins: readonly Join[], from: LeadId): LeadId[] {
  const next = joins.find(({ leadId }) => leadId === from)
  return next ? [from, ...pathOf(joins, next.intoId)] : [from]
}

/** This one first, then what went into it, and into those. */
const withAllIn = (joins: readonly Join[], into: LeadId): LeadId[] => [
  into,
  ...joins
    .filter(({ intoId }) => intoId === into)
    .flatMap(({ leadId }) => withAllIn(joins, leadId)),
]

/** Whose site it is: the lead that its identity came with. */
async function knownBy(tx: Queries, site: SiteKey) {
  const [known] = await tx
    .select({ leadId: leadKeys.cameWithId })
    .from(leadKeys)
    .where(and(isKey(site), leadKeys.isIdentity))
  return known?.leadId
}

/** The owner can have chosen a site that only the joined one was found by.
 *  It is theirs again. */
async function cameWith(tx: Queries, ids: LeadId[], website: string | null) {
  const site = website && siteKey(website)
  if (!site) return false
  const known = await knownBy(tx, site)
  return known !== undefined && ids.includes(known)
}

/** Then the one that stayed shows what it did without them. */
function siteBefore(family: Family, after: Family, path: readonly LeadId[]) {
  const last = path.at(-2)
  const isLast = ({ leadId }: Join) => leadId === last
  // Itself it is no longer among them; what it was in still is.
  const still = after.joins.find(isLast)
  const before = (still ?? family.joins.find(isLast))?.before
  if (!before) throw new Error("not joined")
  const { website, hasNoWebsite } = still
    ? merge(before, fieldsOf(after, still.leadId))
    : before
  return { website, hasNoWebsite }
}

/** A lead of its own, recognised by the site it shows. */
async function free(
  tx: Queries,
  leadId: LeadId,
  version: number,
  fields: Shared
) {
  const lastSeen = tx
    .select({ at: max(leadSightings.lastSeenAt) })
    .from(leadSightings)
    .where(eq(leadSightings.leadId, leadId))
  await tx
    .update(leads)
    .set({
      ...fields,
      mergedIntoId: null,
      lastSeenAt: sql`coalesce(${lastSeen}, ${leads.lastSeenAt})`,
      takenApartAt: sql`now()`,
      version,
      changedAt: changedNow,
    })
    .where(eq(leads.id, leadId))
  const site = fields.website && siteKey(fields.website)
  if (!site) return
  if (await knownBy(tx, site)) return
  // Its own, or that of another that is still in it.
  const [hint] = await tx
    .select({ cameWithId: leadKeys.cameWithId })
    .from(leadKeys)
    .where(and(eq(leadKeys.leadId, leadId), isKey(site)))
    .orderBy(desc(eq(leadKeys.cameWithId, leadId)))
    .limit(1)
  await makeIdentity(tx, { leadId, cameWithId: leadId, ...hint }, site)
}

/** Or the question would come back. */
async function refuseAll(
  tx: Queries,
  staysId: LeadId,
  [joinedId, ...into]: readonly LeadId[]
) {
  if (!joinedId) return
  const joined = { now: joinedId, cameWith: joinedId }
  await tx
    .insert(leadNotSame)
    .values(
      into.map((id) => {
        const other = { now: staysId, cameWith: id }
        // As the database sorts them.
        const [one, two] = joinedId < id ? [joined, other] : [other, joined]
        return {
          leadId: one.now,
          otherId: two.now,
          cameWithId: one.cameWith,
          otherCameWithId: two.cameWith,
        }
      })
    )
    .onConflictDoNothing()
}
