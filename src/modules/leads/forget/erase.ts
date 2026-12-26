// Deleting a lead for good (SPEC-leads, "The two months, and deleting").
import { and, eq, inArray, or } from "void/db"
import { log } from "#/modules/foundation"
import type { LeadId } from "../contract.ts"
import type { Database, Queries } from "../db.ts"
import {
  CameSecond,
  lockJoined,
  lockLead,
  onceMoreIfSecond,
  stayedOf,
  type StoredLead,
} from "../lock.ts"
import {
  leadKeys,
  leads,
  leadSightings,
  type TombstoneReason,
} from "../schema.ts"
import type { LeadKey } from "../identity/keys.ts"
import { pagesOf, plainOf } from "../identity/spellings.ts"
import { type HashKey, type HashOf, hashWith } from "./hash.ts"
import { addTombstones, lockHashes, sureHashes } from "./tombstones.ts"

export async function eraseLead(
  { db, hashKey }: { db: Database; hashKey: HashKey },
  { leadId, isByRequest }: { leadId: LeadId; isByRequest: boolean }
): Promise<{ erased: boolean }> {
  const hashOf = hashWith(hashKey)
  const reason = isByRequest ? "on-request" : "deleted"
  const erased = await onceMoreIfSecond(db, "leads.erase", (tx) =>
    forget(tx, hashOf, { leadId, reason })
  )
  if (erased) log.info("leads.lead.erased", { leadId: erased.id, reason })
  return { erased: erased !== undefined }
}

/** The lead, those that were joined into it, and all they have. */
async function forget(
  tx: Queries,
  hashOf: HashOf,
  { leadId, reason }: { leadId: LeadId; reason: TombstoneReason }
): Promise<StoredLead | undefined> {
  const [stayed] = await stayedOf(tx, leadId)
  if (!stayed) return
  const before = await hashesToKeep(tx, hashOf, { leadId: stayed.id, reason })
  await lockHashes(tx, before, { toDelete: true })
  const lead = await lockLead(tx, leadId)
  if (!lead) return
  // It can have got another one until it was locked.
  const now = await hashesToKeep(tx, hashOf, { leadId: lead.id, reason })
  if (!now.every((hash) => before.includes(hash))) throw new CameSecond()
  // They go with it: in the order that everybody locks them.
  await lockJoined(tx, lead.id)
  await tx.delete(leads).where(eq(leads.id, lead.id))
  await addTombstones(tx, now, reason)
  return lead
}

/** For somebody who asked, also every other site, page, address and account of
 *  theirs. Never a name or a mail service: others have those too. */
async function hashesToKeep(
  tx: Queries,
  hashOf: HashOf,
  { leadId, reason }: { leadId: LeadId; reason: TombstoneReason }
): Promise<string[]> {
  const sure = await sureHashes(tx, hashOf, [leadId])
  const others =
    reason === "on-request" ? (await theirKeys(tx, leadId)).map(hashOf) : []
  return [...new Set([...sure.map(({ hash }) => hash), ...others])]
}

/** Every site, page, address and account that is theirs for sure. */
export async function theirKeys(
  tx: Queries,
  leadId: LeadId
): Promise<Pick<LeadKey, "type" | "value">[]> {
  const keys = await tx
    .select({ type: leadKeys.type, value: leadKeys.value })
    .from(leadKeys)
    .where(
      and(
        eq(leadKeys.leadId, leadId),
        or(leadKeys.wasSite, inArray(leadKeys.type, ["email", "profile"]))
      )
    )
  const links = await theirLinks(tx, leadId)
  return [...keys, ...keys.map(plainOf), ...links.flatMap(pagesOf)]
}

/** Its websites, and where its accounts are. */
export async function theirLinks(
  tx: Queries,
  leadId: LeadId
): Promise<string[]> {
  // Also of those that were joined into it.
  const shown = await tx
    .select({ website: leads.website })
    .from(leads)
    .where(or(eq(leads.id, leadId), eq(leads.mergedIntoId, leadId)))
  const sightings = await tx
    .select({ website: leadSightings.website, profile: leadSightings.profile })
    .from(leadSightings)
    .where(eq(leadSightings.leadId, leadId))
  const links = [
    ...shown.map(({ website }) => website),
    ...sightings.flatMap(({ website, profile }) => [website, profile?.url]),
  ]
  return [...new Set(links.filter((link) => typeof link === "string"))]
}
