// What a source found becomes a sighting of a lead (SPEC-leads L1). Two
// unique indexes decide a race: one lead for an identity, one sighting for an
// item. Who comes second starts over, and then finds what the first one made.
import { and, eq, lt, type SQL, sql } from "void/db"
import { log, timedQuery } from "#/modules/foundation"
import { changedNow } from "../changed.ts"
import type { Database, Queries } from "../db.ts"
import { keysOf, type LeadKey } from "../identity/keys.ts"
import { logAsked, type Question, questionsOf } from "../same/questions.ts"
import { leadKeys, leads, leadSightings, type LeadId } from "../schema.ts"
import type { Sighting, Source } from "./sighting.ts"

/** Given once, in src/server: the Worker's secret, and every module's
 *  sources. */
export type LeadsAccess = {
  hashKey: () => string | undefined
  sources: readonly Source[]
}
export type LeadsDeps = { db: Database; leads: LeadsAccess }

export type Recorded =
  | { ok: true; leadId: LeadId; isNewLead: boolean; isNewSighting: boolean }
  | { ok: false; reason: "DISMISSED" | "DELETED_ON_REQUEST" }

const MOST_AT_ONCE = 100
const MOST_TRIES = 5

/** At most 100, of one source. One answer for each, in the same order. When
 *  the database fails it throws: those before are saved, and the whole batch
 *  may be sent again. */
export async function recordSightings(
  { db, leads: { sources } }: LeadsDeps,
  source: Source,
  sightings: readonly Sighting[]
): Promise<Recorded[]> {
  if (!sources.some(({ id }) => id === source.id))
    throw new Error(`${source.id} isn't in the list of sources`)
  if (sightings.length > MOST_AT_ONCE)
    throw new RangeError(`at most ${MOST_AT_ONCE} sightings at once`)
  const recorded: Recorded[] = []
  try {
    for (const sighting of sightings)
      recorded.push(await recordOne(db, source, sighting))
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

/** Somebody else was first with this identity or this item. It undoes the
 *  transaction, and isn't a failure. */
export class CameSecond extends Error {}

async function recordOne(db: Database, source: Source, sighting: Sighting) {
  const { recorded, asked } = await onceMoreIfSecond(db, "leads.record", (tx) =>
    record(tx, source, sighting)
  )
  if (recorded.ok) logAsked(recorded.leadId, asked)
  return recorded
}

/** All of it or nothing. Who comes second starts over. */
export async function onceMoreIfSecond<T>(
  db: Database,
  /** In the log. */
  name: string,
  work: (tx: Queries) => Promise<T>
): Promise<T> {
  for (let tried = 1; tried <= MOST_TRIES; tried += 1) {
    const done = await timedQuery(name, () =>
      db
        .transaction(async (tx) => ({ value: await work(tx) }))
        .catch((error: unknown) => {
          if (error instanceof CameSecond) return undefined
          throw error
        })
    )
    if (done) return done.value
  }
  throw new Error("somebody else was first, each time")
}

async function record(
  tx: Queries,
  source: Source,
  sighting: Sighting
): Promise<{ recorded: Recorded; asked: Question[] }> {
  const keys = keysOf(source, sighting)
  const known = await findLead(tx, source, sighting.itemId, keys)
  if (known?.status === "dismissed")
    return { recorded: { ok: false, reason: "DISMISSED" }, asked: [] }

  if (known?.isByItem) {
    const seen = await seeAgain(tx, source, sighting)
    let asked: Question[] = []
    if (seen) {
      // Another lead may have it already: then it is a hint like the others.
      if (!(await hasIdentity(tx, known.id)))
        await takeIdentity(tx, known.id, keys)
      asked = await addTo(tx, known.id, sighting, keys, seen.isChanged)
    }
    return {
      recorded: {
        ok: true,
        leadId: known.id,
        isNewLead: false,
        isNewSighting: false,
      },
      asked,
    }
  }
  const leadId = known?.id ?? (await makeLead(tx, sighting, keys))
  await insertSighting(tx, leadId, source, sighting)
  const asked = await addTo(tx, leadId, sighting, keys, true)
  return {
    recorded: { ok: true, leadId, isNewLead: !known, isNewSighting: true },
    asked,
  }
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
  const byItem = tx
    .select({ leadId: leadSightings.leadId })
    .from(leadSightings)
    .where(
      and(
        eq(leadSightings.sourceId, source.id),
        eq(leadSightings.itemId, itemId)
      )
    )
  const identity = keys.find((key) => key.isIdentity)
  const byIdentity =
    identity &&
    tx
      .select({ leadId: leadKeys.leadId })
      .from(leadKeys)
      .where(
        and(
          eq(leadKeys.type, identity.type),
          eq(leadKeys.value, identity.value),
          leadKeys.isIdentity
        )
      )
  const [lead] = await tx
    .select({
      id: leads.id,
      status: leads.status,
      isByItem: sql<boolean>`${byItem} is not null`,
    })
    .from(leads)
    .where(
      eq(
        leads.id,
        byIdentity ? sql`coalesce(${byItem}, ${byIdentity})` : byItem
      )
    )
    .for("update")
  return lead
}

export async function makeLead(
  tx: Queries,
  { kind, name, website, category, country, seenAt }: Sighting,
  keys: readonly LeadKey[]
): Promise<LeadId> {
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
  if (!(await takeIdentity(tx, lead.id, keys))) throw new CameSecond()
  return lead.id
}

/** Only true for as long as the lead is locked. findLead can't tell: what it
 *  reads beside the lead is from before it waited for the lock. */
async function hasIdentity(tx: Queries, leadId: LeadId): Promise<boolean> {
  const [identity] = await tx
    .select({ id: leadKeys.id })
    .from(leadKeys)
    .where(and(eq(leadKeys.leadId, leadId), leadKeys.isIdentity))
    .limit(1)
  return identity !== undefined
}

/** False when another lead has it, or this one has it as a hint already. */
async function takeIdentity(
  tx: Queries,
  leadId: LeadId,
  keys: readonly LeadKey[]
): Promise<boolean> {
  const identity = keys.find((key) => key.isIdentity)
  if (!identity) return true
  const mine = await tx
    .insert(leadKeys)
    .values({ ...identity, leadId, cameWithId: leadId })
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
  leadId: LeadId,
  source: Source,
  sighting: Sighting
) {
  const mine = await tx
    .insert(leadSightings)
    .values({
      ...contentOf(sighting),
      leadId,
      cameWithId: leadId,
      sourceId: source.id,
      itemId: sighting.itemId,
      firstSeenAt: sighting.seenAt,
    })
    .onConflictDoNothing()
    .returning({ id: leadSightings.id })
  if (mine.length === 0) throw new CameSecond()
}

/** Undefined when it was seen later than this already: a job that ran late. */
async function seeAgain(tx: Queries, source: Source, sighting: Sighting) {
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

/** Its days start again, and it gets what it didn't have yet. What it has
 *  stays: the owner may have corrected it. The questions that come with it. */
export async function addTo(
  tx: Queries,
  leadId: LeadId,
  { seenAt, ...found }: Sighting,
  keys: readonly LeadKey[],
  /** For later modules. Only seen again is nothing new. */
  isChanged: boolean
): Promise<Question[]> {
  const website = found.website ?? null
  const getsWebsite = sql`${leads.website} is null and not ${leads.hasNoWebsite} and ${website}::text is not null`
  const update = (from: Pick<Queries, "update">) =>
    from
      .update(leads)
      .set({
        lastSeenAt: sql`greatest(${leads.lastSeenAt}, ${seenAt.toISOString()}::timestamptz)`,
        website: sql`case when ${getsWebsite} then ${website} else ${leads.website} end`,
        category: sql`coalesce(${leads.category}, ${found.category ?? null})`,
        country: sql`coalesce(${leads.country}, ${found.country ?? null})`,
        version: sql`${leads.version} + (${getsWebsite})::int`,
        changedAt: sql`case when ${isChanged} or (${getsWebsite}) then ${changedNow} else ${leads.changedAt} end`,
      })
      .where(eq(leads.id, leadId))
  if (keys.length === 0) {
    await update(tx)
    return []
  }
  // What isn't the lead's identity by now is a hint.
  const hints = tx.$with("hints").as(
    tx
      .insert(leadKeys)
      .values(
        keys.map(({ type, value }) => ({
          type,
          value,
          isIdentity: false,
          leadId,
          cameWithId: leadId,
        }))
      )
      .onConflictDoNothing()
      .returning({ id: leadKeys.id })
  )
  await update(tx.with(hints))
  // Only seen again asks nothing new, and is most of what comes.
  return isChanged ? questionsOf(tx, leadId, { onlyNew: true }) : []
}
