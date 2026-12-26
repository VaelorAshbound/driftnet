// What a source found becomes a sighting of a lead (SPEC-leads L1). Two
// unique indexes decide a race: one lead for an identity, one sighting for an
// item. Who comes second starts over, and then finds what the first one made.
import { and, eq, lt, or, type SQL, sql } from "void/db"
import { log } from "#/modules/foundation"
import { changedNow } from "../changed.ts"
import type { Database, Queries } from "../db.ts"
import { type HashKey, type HashOf, hashWith } from "../forget/hash.ts"
import {
  hashesOf,
  isOnRequest,
  lockHashes,
  readTombstones,
} from "../forget/tombstones.ts"
import { keysOf, type LeadKey } from "../identity/keys.ts"
import { siteKey } from "../identity/website.ts"
import {
  CameSecond,
  hasMovedOn,
  lockJoined,
  onceMoreIfSecond,
} from "../lock.ts"
import { logAsked, type Question, questionsOf } from "../same/questions.ts"
import {
  leadJoins,
  leadKeys,
  leads,
  leadSightings,
  type LeadId,
} from "../schema.ts"
import type { Sighting, Source } from "./sighting.ts"
import { hasIdentity, type Place } from "./site.ts"

/** Given once, in src/server: the Worker's secret, and every module's
 *  sources. */
export type LeadsAccess = {
  hashKey: HashKey
  sources: readonly Source[]
}
export type LeadsDeps = { db: Database; leads: LeadsAccess }

export type Recorded =
  | { ok: true; leadId: LeadId; isNewLead: boolean; isNewSighting: boolean }
  | { ok: false; reason: "DISMISSED" | "DELETED_ON_REQUEST" }

const MOST_AT_ONCE = 100

/** At most 100, of one source. One answer for each, in the same order. When
 *  the database fails it throws: those before are saved, and the whole batch
 *  may be sent again. */
export async function recordSightings(
  { db, leads: { sources, hashKey } }: LeadsDeps,
  source: Source,
  sightings: readonly Sighting[]
): Promise<Recorded[]> {
  if (!sources.some(({ id }) => id === source.id))
    throw new Error(`${source.id} isn't in the list of sources`)
  if (sightings.length > MOST_AT_ONCE)
    throw new RangeError(`at most ${MOST_AT_ONCE} sightings at once`)
  const recorded: Recorded[] = []
  try {
    const hashOf = hashWith(hashKey)
    for (const sighting of sightings)
      recorded.push(await recordOne(db, hashOf, source, sighting))
  } finally {
    report(source, sightings.length, recorded)
  }
  return recorded
}

function report(source: Source, given: number, recorded: Recorded[]) {
  const saved = recorded.filter((one) => one.ok)
  // The one that failed, and those after it.
  const notSaved = given - recorded.length
  log[notSaved > 0 ? "warn" : "info"]("leads.sightings.recorded", {
    source: source.id,
    given,
    newLeads: saved.filter((one) => one.isNewLead).length,
    newSightings: saved.filter((one) => one.isNewSighting).length,
    refused: recorded.length - saved.length,
    notSaved,
  })
}

async function recordOne(
  db: Database,
  hashOf: HashOf,
  source: Source,
  sighting: Sighting
) {
  const { recorded, asked } = await onceMoreIfSecond(db, "leads.record", (tx) =>
    record(tx, hashOf, source, sighting)
  )
  if (recorded.ok) logAsked(recorded.leadId, asked)
  return recorded
}

async function record(
  tx: Queries,
  hashOf: HashOf,
  source: Source,
  sighting: Sighting
): Promise<{ recorded: Recorded; asked: Question[] }> {
  const refused = (reason: "DISMISSED" | "DELETED_ON_REQUEST") => ({
    recorded: { ok: false as const, reason },
    asked: [],
  })
  const keys = keysOf(source, sighting)
  const hashes = hashesOf(hashOf, source, sighting, keys)
  await lockHashes(tx, hashes.asked)
  const tombstones = await readTombstones(tx, hashes.asked)
  if (isOnRequest(tombstones)) return refused("DELETED_ON_REQUEST")
  const known = await findLead(tx, source, sighting.itemId, keys)
  if (known?.status === "dismissed") return refused("DISMISSED")
  // An item that is known can name a site that was deleted, and nobody has.
  const away = hashes.sure.filter((hash) => !known || hash !== hashes.item)
  if (
    !known?.isIdentityKnown &&
    tombstones.some(({ hash }) => away.includes(hash))
  )
    return refused("DISMISSED")

  if (known?.isByItem) {
    const asked = await seeAgain(tx, known, source, sighting, keys)
    return {
      recorded: savedAs(known, { isNewLead: false, isNewSighting: false }),
      asked,
    }
  }
  const place = known ?? (await makeLead(tx, sighting, keys))
  await insertSighting(tx, place, source, sighting)
  const asked = await addTo(tx, place, sighting, keys, true)
  return {
    recorded: savedAs(place, { isNewLead: !known, isNewSighting: true }),
    asked,
  }
}

const savedAs = (
  { leadId }: Place,
  is: { isNewLead: boolean; isNewSighting: boolean }
): Recorded => ({ ok: true, leadId, ...is })

/** An item that the lead has already. Nothing changes when it was seen later
 *  than this. */
async function seeAgain(
  tx: Queries,
  known: Place,
  source: Source,
  sighting: Sighting,
  keys: readonly LeadKey[]
): Promise<Question[]> {
  const seen = await updateSighting(tx, source, sighting)
  if (!seen) return []
  // Another lead may have it already: then it is a hint like the others.
  if (!(await hasIdentity(tx, known))) await takeIdentity(tx, known, keys)
  return addTo(tx, known, sighting, keys, seen.isChanged)
}

/** The lead that has this item already, or else this identity. Locked until
 *  the end: who dismisses it now waits, or was first. In one question, since
 *  others wait as long as this one asks. */
export async function findLead(
  tx: Queries,
  source: Source,
  itemId: string,
  keys: readonly LeadKey[]
) {
  const byItem = (whose: "leadId" | "cameWithId") =>
    tx
      .select({ id: leadSightings[whose] })
      .from(leadSightings)
      .where(
        and(
          eq(leadSightings.sourceId, source.id),
          eq(leadSightings.itemId, itemId)
        )
      )
  const identity = keys.find((key) => key.isIdentity)
  const byIdentity = (whose: "leadId" | "cameWithId") =>
    identity &&
    tx
      .select({ id: leadKeys[whose] })
      .from(leadKeys)
      .where(
        and(
          eq(leadKeys.type, identity.type),
          eq(leadKeys.value, identity.value),
          leadKeys.isIdentity
        )
      )
  // It is somebody's identity, or this lead has had it already: as a hint, when
  // its double had it first. By its full name, or it would be the key's own id.
  const isKnown = identity
    ? sql<boolean>`exists (${tx
        .select({ id: leadKeys.id })
        .from(leadKeys)
        .where(
          and(
            eq(leadKeys.type, identity.type),
            eq(leadKeys.value, identity.value),
            or(
              leadKeys.isIdentity,
              and(
                eq(leadKeys.leadId, sql`${leads}.${sql.identifier("id")}`),
                // Not where it only has its mail.
                identity.type === "domain" ? leadKeys.wasSite : undefined
              )
            )
          )
        )})`
    : sql<boolean>`false`
  const found = (whose: "leadId" | "cameWithId") =>
    sql<LeadId>`coalesce(${byItem(whose)}, ${byIdentity(whose) ?? sql`null`})`
  const [lead] = await tx
    .select({
      leadId: leads.id,
      cameWithId: found("cameWithId"),
      status: leads.status,
      isByItem: sql<boolean>`${byItem("leadId")} is not null`,
      isIdentityKnown: isKnown,
      hasMovedOn: hasMovedOn(tx),
    })
    .from(leads)
    .where(eq(leads.id, found("leadId")))
    .for("update")
  if (lead?.hasMovedOn) throw new CameSecond()
  // What is found for a joined one is written on its row too.
  if (lead && lead.cameWithId !== lead.leadId) await lockJoined(tx, lead.leadId)
  return lead
}

export async function makeLead(
  tx: Queries,
  { kind, name, website, category, country, seenAt }: Sighting,
  keys: readonly LeadKey[]
): Promise<Place> {
  const [lead] = await tx
    .insert(leads)
    .values({
      kind,
      name,
      website,
      category,
      country,
      lastSeenAt: seenAt,
      changedAt: changedNow,
    })
    .returning({ id: leads.id })
  if (!lead) throw new Error("the new lead has no id")
  const place = { leadId: lead.id, cameWithId: lead.id }
  if (!(await takeIdentity(tx, place, keys))) throw new CameSecond()
  return place
}

/** A sighting's website is its surest key; the domain of its mail never is. */
const isSite = ({ type, isIdentity }: LeadKey) =>
  isIdentity && (type === "domain" || type === "page")

/** False when another lead has it, or this one has it as a hint already. */
async function takeIdentity(
  tx: Queries,
  { leadId, cameWithId }: Place,
  keys: readonly LeadKey[]
): Promise<boolean> {
  const identity = keys.find((key) => key.isIdentity)
  if (!identity) return true
  const mine = await tx
    .insert(leadKeys)
    .values({ ...identity, wasSite: isSite(identity), leadId, cameWithId })
    .onConflictDoNothing()
    .returning({ id: leadKeys.id })
  return mine.length > 0
}

/** What the source said, a null for what it didn't. */
const contentOf = (sighting: Sighting) => ({
  kind: sighting.kind,
  name: sighting.name,
  website: sighting.website ?? null,
  email: sighting.email ?? null,
  profile: sighting.profile ?? null,
  country: sighting.country ?? null,
  category: sighting.category ?? null,
  title: sighting.title ?? null,
  text: sighting.text ?? null,
  url: sighting.url ?? null,
  postedAt: sighting.postedAt ?? null,
  facts: sighting.facts,
  lastSeenAt: sighting.seenAt,
})

export async function insertSighting(
  tx: Queries,
  { leadId, cameWithId }: Place,
  source: Source,
  sighting: Sighting
) {
  const mine = await tx
    .insert(leadSightings)
    .values({
      ...contentOf(sighting),
      leadId,
      cameWithId,
      sourceId: source.id,
      itemId: sighting.itemId,
      firstSeenAt: sighting.seenAt,
    })
    .onConflictDoNothing()
    .returning({ id: leadSightings.id })
  if (mine.length === 0) throw new CameSecond()
}

/** Undefined when it was seen later than this already: a job that ran late. */
async function updateSighting(tx: Queries, source: Source, sighting: Sighting) {
  const { lastSeenAt, ...content } = contentOf(sighting)
  const words = Object.keys(content).map(
    (field) => leadSightings[field as keyof typeof content]
  )
  const all = (version: SQL) =>
    sql.join(
      words.map(({ name }) => sql`${version}.${sql.identifier(name)}`),
      sql`, `
    )
  const [seen] = await tx
    .update(leadSightings)
    .set({ ...content, lastSeenAt })
    .where(
      and(
        eq(leadSightings.sourceId, source.id),
        eq(leadSightings.itemId, sighting.itemId),
        lt(leadSightings.lastSeenAt, sighting.seenAt)
      )
    )
    .returning({
      isChanged: sql<boolean>`(${all(sql`old`)}) is distinct from (${all(sql`new`)})`,
    })
  return seen
}

type Found = Pick<Sighting, "website" | "category" | "country">

/** What a lead gets from it: only what it doesn't have. */
function fillWith(found: Found) {
  // A link that says nobody's name, as a short one, could lead anywhere.
  const website = found.website && siteKey(found.website) ? found.website : null
  const getsWebsite = sql`${leads.website} is null and not ${leads.hasNoWebsite} and ${website}::text is not null`
  return {
    getsWebsite,
    website: sql`case when ${getsWebsite} then ${website} else ${leads.website} end`,
    category: sql`coalesce(${leads.category}, ${found.category ?? null})`,
    country: sql`coalesce(${leads.country}, ${found.country ?? null})`,
  }
}

/** Found for one that was joined: its own row has it too, and that of each it
 *  went into on the way. Taken out, it takes it along. */
async function fillJoined(
  tx: Queries,
  { leadId, cameWithId }: Place,
  found: Found
) {
  const way = sql`(with recursive way (id) as (select ${cameWithId}::uuid union select ${leadJoins.intoId} from ${leadJoins} join way on ${leadJoins.leadId} = way.id) select id from way where id <> ${leadId})`
  const { getsWebsite: _, ...filled } = fillWith(found)
  await tx
    .update(leads)
    .set(filled)
    .where(sql`${leads.id} in ${way}`)
}

/** Its days start again, and it gets what it didn't have yet. What it has
 *  stays: the owner may have corrected it. The questions that come with it. */
export async function addTo(
  tx: Queries,
  { leadId, cameWithId }: Place,
  { seenAt, ...found }: Sighting,
  keys: readonly LeadKey[],
  /** For later modules. Only seen again is nothing new. */
  isChanged: boolean
): Promise<Question[]> {
  const { getsWebsite, ...filled } = fillWith(found)
  const update = (from: Pick<Queries, "update">) =>
    from
      .update(leads)
      .set({
        lastSeenAt: sql`greatest(${leads.lastSeenAt}, ${seenAt.toISOString()}::timestamptz)`,
        ...filled,
        version: sql`${leads.version} + (${getsWebsite})::int`,
        changedAt: sql`case when ${isChanged} or (${getsWebsite}) then ${changedNow} else ${leads.changedAt} end`,
      })
      .where(eq(leads.id, leadId))
  if (cameWithId !== leadId) await fillJoined(tx, { leadId, cameWithId }, found)
  if (keys.length === 0) {
    await update(tx)
    return []
  }
  // What isn't the lead's identity by now is a hint.
  const hints = tx.$with("hints").as(
    tx
      .insert(leadKeys)
      .values(
        keys.map((key) => ({
          type: key.type,
          value: key.value,
          isIdentity: false,
          wasSite: isSite(key),
          leadId,
          cameWithId,
        }))
      )
      .onConflictDoUpdate({
        target: [leadKeys.cameWithId, leadKeys.type, leadKeys.value],
        set: { wasSite: true },
        setWhere: sql`excluded.was_site and not ${leadKeys.wasSite}`,
      })
      .returning({ id: leadKeys.id })
  )
  await update(tx.with(hints))
  // Only seen again asks nothing new, and is most of what comes.
  return isChanged ? questionsOf(tx, leadId, { onlyNew: true }) : []
}
