// Deleting a lead for good (SPEC-leads, "The three months, and deleting").
import { eq } from "void/db"
import { log } from "#/modules/foundation"
import type { LeadId } from "../contract.ts"
import type { Database, Queries } from "../db.ts"
import { registrable, siteKey } from "../identity/website.ts"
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
import { type HashKey, type HashOf, hashWith, type Mark } from "./hash.ts"
import { addTombstones, itemMark, lockHashes } from "./tombstones.ts"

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

/** Its identities, and its items at their sources. For somebody who asked,
 *  also every other site, page, address and account of theirs. Never a name
 *  or a mail service: others have those too. */
async function hashesToKeep(
  tx: Queries,
  hashOf: HashOf,
  { leadId, reason }: { leadId: LeadId; reason: TombstoneReason }
): Promise<string[]> {
  const keys = await tx
    .select({
      type: leadKeys.type,
      value: leadKeys.value,
      isIdentity: leadKeys.isIdentity,
    })
    .from(leadKeys)
    .where(eq(leadKeys.leadId, leadId))
  const sightings = await tx
    .select({
      sourceId: leadSightings.sourceId,
      itemId: leadSightings.itemId,
      website: leadSightings.website,
    })
    .from(leadSightings)
    .where(eq(leadSightings.leadId, leadId))
  const marks: Mark[] = [
    ...keys.filter(({ isIdentity }) => isIdentity),
    ...sightings.map(({ sourceId, itemId }) => itemMark(sourceId, itemId)),
  ]
  if (reason === "on-request") {
    const services = keys
      .filter(({ type }) => type === "email")
      .map(({ value }) => registrable(value.slice(value.indexOf("@") + 1)))
    marks.push(
      ...keys.filter(
        ({ type, value }) =>
          type === "page" ||
          type === "email" ||
          type === "profile" ||
          (type === "domain" && !services.includes(value))
      ),
      // One that is also their mail's: then it is theirs after all.
      ...sightings.flatMap(({ website }) => {
        const site = website && siteKey(website)
        return site ? [site] : []
      })
    )
  }
  return [...new Set(marks.map(hashOf))]
}
