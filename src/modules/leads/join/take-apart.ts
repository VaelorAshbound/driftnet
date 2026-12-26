// Two were joined by mistake (SPEC-leads, "Who is who"). Each gets back what
// it came with, and keeps what came to it since.
import { and, eq, inArray, max, sql } from "void/db"
import type { PgColumn } from "void/schema-pg"
import { log } from "#/modules/foundation"
import { changedNow } from "../changed.ts"
import type { LeadId } from "../contract.ts"
import type { Database, Queries } from "../db.ts"
import { siteKey } from "../identity/website.ts"
import {
  lockJoined,
  lockLead,
  onceMoreIfSecond,
  type StoredLead,
} from "../lock.ts"
import {
  hasIdentity,
  isKey,
  isPageOf,
  knownBy,
  makeIdentity,
  whoseSite,
} from "../record/site.ts"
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
  const website = await free(tx, stays.id, version, {
    ...now,
    ...(isTheirs && siteBefore(family, after, path)),
  })
  await free(tx, joinedId, version, fieldsOf(after, joinedId), {
    id: stays.id,
    website,
  })
  await refuseAll(tx, { goes, joinedId }, { path, staysId: stays.id })
  return { ok: true, changed: true, leadId: stays.id }
}

async function readFamily(tx: Queries, stays: StoredLead) {
  const rows = [stays, ...(await lockJoined(tx, stays.id))]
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

/** The owner can have chosen a site that only the joined one was found by.
 *  It is theirs again. */
async function cameWith(tx: Queries, ids: LeadId[], website: string | null) {
  const site = website && siteKey(website)
  if (!site) return false
  const known = await knownBy(tx, site)
  return known !== undefined && ids.includes(known.cameWithId)
}

/** Then the one that stayed shows what it did without them. */
function siteBefore(family: Family, after: Family, path: readonly LeadId[]) {
  const [last, stays] = path.slice(-2)
  const isLast = ({ leadId }: Join) => leadId === last
  // Itself it is no longer among them; what it was in still is.
  const still = after.joins.find(isLast)
  const before = (still ?? family.joins.find(isLast))?.before
  if (!before) throw new Error("not joined")
  let shows = still ? merge(before, fieldsOf(after, still.leadId)) : before
  // And what went into it later.
  for (const { leadId, intoId } of family.joins.slice(
    family.joins.findIndex(isLast) + 1
  ))
    if (intoId === stays) shows = merge(shows, fieldsOf(after, leadId))
  return { website: shows.website, hasNoWebsite: shows.hasNoWebsite }
}

/** The first that any of its own sources said. Not a link that says nobody's
 *  name: that could lead anywhere. */
async function firstSite(tx: Queries, leadId: LeadId) {
  const said = await tx
    .select({ website: leadSightings.website })
    .from(leadSightings)
    .where(eq(leadSightings.cameWithId, leadId))
    .orderBy(leadSightings.createdAt, leadSightings.id)
  return (
    said.find(({ website }) => website && siteKey(website))?.website ?? null
  )
}

/** A lead of its own, recognised by the site it shows. */
async function free(
  tx: Queries,
  leadId: LeadId,
  version: number,
  fields: Shared,
  /** For the joined one: whom it leaves. */
  stays?: { id: LeadId; website: string | null | undefined }
) {
  const lastSeen = tx
    .select({ at: max(leadSightings.lastSeenAt) })
    .from(leadSightings)
    .where(eq(leadSightings.leadId, leadId))
  // The first that any of its own sources said, where it has nothing: what was
  // here meanwhile was the other's. Not of one that is still in it: the owner
  // may have corrected that one.
  const firstSaid = <T>(column: PgColumn) =>
    sql<T>`(select ${column} from ${leadSightings} where ${leadSightings.cameWithId} = ${leadId} and ${column} is not null order by ${leadSightings.createdAt}, ${leadSightings.id} limit 1)`
  const [shown] = await tx
    .update(leads)
    .set({
      ...fields,
      category: fields.category ?? firstSaid(leadSightings.category),
      country: fields.country ?? firstSaid(leadSightings.country),
      ...(!fields.website &&
        !fields.hasNoWebsite && { website: await firstSite(tx, leadId) }),
      mergedIntoId: null,
      lastSeenAt: sql`coalesce(${lastSeen}, ${leads.lastSeenAt})`,
      takenApartAt: sql`now()`,
      version,
      changedAt: changedNow,
    })
    .where(eq(leads.id, leadId))
    .returning({ website: leads.website })
  const site = shown?.website && siteKey(shown.website)
  const known = site && (await knownBy(tx, site))
  if (
    known &&
    known.cameWithId === stays?.id &&
    !isPageOf(stays.website, site)
  ) {
    // The owner had made it theirs, and it was this one's.
    await tx
      .update(leadKeys)
      .set({ isIdentity: false })
      .where(and(isKey(site), leadKeys.isIdentity))
    await makeIdentity(tx, { leadId, cameWithId: leadId }, site)
  }
  if (!site || known) return shown?.website
  const place = { leadId, cameWithId: await whoseSite(tx, leadId, site) }
  // Known by something else, it may only have asked by its site before. Only
  // the owner makes more of a question.
  if (!(await hasIdentity(tx, place))) await makeIdentity(tx, place, site)
  return shown.website
}

/** Or the question would come back. */
async function refuseAll(
  tx: Queries,
  { goes, joinedId }: { goes: LeadId[]; joinedId: LeadId },
  { path, staysId }: { path: LeadId[]; staysId: LeadId }
) {
  const pairs = goes.flatMap((gone) =>
    path.slice(1).map((left) => {
      const out = { now: joinedId, cameWith: gone }
      const other = { now: staysId, cameWith: left }
      // As the database sorts them.
      const [one, two] = gone < left ? [out, other] : [other, out]
      return {
        leadId: one.now,
        otherId: two.now,
        cameWithId: one.cameWith,
        otherCameWithId: two.cameWith,
      }
    })
  )
  await tx.insert(leadNotSame).values(pairs).onConflictDoNothing()
}
