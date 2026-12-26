// Who was deleted, and may not come back by itself. Everybody locks in one
// order: first what they are about to write or look for here, then the lead.
// No index can decide this one: the lead is in another table.
import { and, inArray, ne, sql } from "void/db"
import type { Queries } from "../db.ts"
import type { LeadKey } from "../identity/keys.ts"
import { isMailService } from "../identity/platforms.ts"
import { pagesOf, sitesAround, spellingsOf } from "../identity/spellings.ts"
import { pageOf } from "../identity/website.ts"
import type { Sighting, Source } from "../record/sighting.ts"
import {
  type LeadId,
  leadKeys,
  leadSightings,
  leadTombstones,
  type TombstoneReason,
} from "../schema.ts"
import type { HashOf, Mark } from "./hash.ts"

export type Tombstone = { hash: string; reason: TombstoneReason }

export const itemMark = (sourceId: string, itemId: string): Mark => ({
  type: "item",
  value: `${sourceId}:${itemId}`,
})

/** What a sighting could be one of the deleted by: all but its name and its
 *  mail service, which others share. `sure` is what makes it the same lead: its
 *  `item`, and its identity. `asked` is `all` and every other spelling, for who
 *  asked. */
export function hashesOf(
  hashOf: HashOf,
  source: Source,
  {
    itemId,
    profile,
    website,
  }: Pick<Sighting, "itemId" | "profile" | "website">,
  keys: readonly LeadKey[]
): { item: string; sure: string[]; all: string[]; asked: string[] } {
  const item = hashOf(itemMark(source.id, itemId))
  const sure = keys.filter(({ isIdentity }) => isIdentity)
  const others: Pick<LeadKey, "type" | "value">[] = keys
    .filter(({ isIdentity, type }) => !isIdentity && type !== "name")
    .filter(({ type, value }) => type !== "domain" || !isMailService(value))
  const page = pageOf(profile?.url)
  if (page) others.push(page)
  const all = [item, ...[...sure, ...others].map(hashOf)]
  const around = [
    ...(website ? sitesAround(website) : []),
    // Not the site that an account is on: that isn't theirs.
    ...(profile?.url ? sitesAround(profile.url) : []).filter(
      ({ type }) => type === "page"
    ),
    // But a newsletter is, and has no page.
    ...pagesOf(profile?.url),
  ]
  const spellings = [...sure, ...others, ...around].flatMap(spellingsOf)
  return {
    item,
    sure: [item, ...sure.map(hashOf)],
    all,
    asked: [...new Set([...all, ...spellings.map(hashOf)])],
  }
}

/** Until the transaction ends nobody deletes a lead with one of these, or
 *  (`toDelete`) nobody adds one either. */
export async function lockHashes(
  tx: Queries,
  hashes: readonly string[],
  { toDelete = false } = {}
): Promise<void> {
  // All in one order, or two could wait for each other.
  const ids = [...new Set(hashes.map(lockId))].toSorted((a, b) =>
    a < b ? -1 : 1
  )
  if (ids.length === 0) return
  const lock = toDelete
    ? sql`pg_advisory_xact_lock(id)`
    : sql`pg_advisory_xact_lock_shared(id)`
  await tx
    .select({ locked: sql`count(${lock})` })
    .from(sql`unnest(string_to_array(${ids.join()}, ',')::bigint[]) as id`)
}

const lockId = (hash: string) =>
  Buffer.from(hash, "base64url").readBigInt64BE(0)

/** Why these may not come. Only after `lockHashes`. */
export async function readTombstones(
  tx: Queries,
  hashes: readonly string[]
): Promise<Tombstone[]> {
  if (hashes.length === 0) return []
  return tx
    .select({ hash: leadTombstones.hash, reason: leadTombstones.reason })
    .from(leadTombstones)
    .where(inArray(leadTombstones.hash, [...hashes]))
}

/** Somebody asked for it: neither a source nor the owner brings them back. */
export const isOnRequest = (tombstones: readonly Tombstone[]) =>
  tombstones.some(({ reason }) => reason === "on-request")

export async function addTombstones(
  tx: Queries,
  hashes: readonly string[],
  reason: TombstoneReason
): Promise<void> {
  if (hashes.length === 0) return
  await tx
    .insert(leadTombstones)
    .values(hashes.map((hash) => ({ hash, reason })))
    .onConflictDoNothing()
}

/** The owner took it back. Who asked for it themselves stays away. */
export async function removeTombstones(
  tx: Queries,
  hashes: readonly string[]
): Promise<void> {
  if (hashes.length === 0) return
  await tx
    .delete(leadTombstones)
    .where(
      and(
        inArray(leadTombstones.hash, [...hashes]),
        ne(leadTombstones.reason, "on-request")
      )
    )
}

/** Of leads that are deleted: their identities, and their items at their
 *  sources. */
export async function sureHashes(
  tx: Queries,
  hashOf: HashOf,
  leadIds: LeadId[]
): Promise<{ leadId: LeadId; hash: string }[]> {
  if (leadIds.length === 0) return []
  const keys = await tx
    .select({
      leadId: leadKeys.leadId,
      type: leadKeys.type,
      value: leadKeys.value,
    })
    .from(leadKeys)
    .where(and(inArray(leadKeys.leadId, leadIds), leadKeys.isIdentity))
  const items = await tx
    .select({
      leadId: leadSightings.leadId,
      sourceId: leadSightings.sourceId,
      itemId: leadSightings.itemId,
    })
    .from(leadSightings)
    .where(inArray(leadSightings.leadId, leadIds))
  return [
    ...keys.map((key) => ({ leadId: key.leadId, hash: hashOf(key) })),
    ...items.map(({ leadId, sourceId, itemId }) => ({
      leadId,
      hash: hashOf(itemMark(sourceId, itemId)),
    })),
  ]
}
