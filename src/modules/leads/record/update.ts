// The owner corrects a lead (SPEC-leads L2, `lead.update`).
import { and, eq, inArray, not, or } from "void/db"
import type { z } from "zod"
import { log } from "#/modules/foundation"
import { changedNow } from "../changed.ts"
import type { LeadId, Updated, UpdateLead } from "../contract.ts"
import type { Database, Queries } from "../db.ts"
import { type HashKey, type HashOf, hashWith } from "../forget/hash.ts"
import {
  isOnRequest,
  lockHashes,
  readTombstones,
  removeTombstones,
} from "../forget/tombstones.ts"
import { tidyName } from "../identity/name.ts"
import { sitesAround, spellingsOf } from "../identity/spellings.ts"
import { siteKey, websiteOf } from "../identity/website.ts"
import { lockLead, onceMoreIfSecond, type StoredLead } from "../lock.ts"
import {
  askedOf,
  logAsked,
  type Question,
  questionsOf,
} from "../same/questions.ts"
import { leadKeys, leads } from "../schema.ts"
import { LeadName } from "./sighting.ts"
import { isKey, knownBy, makeIdentity, whoseSite } from "./site.ts"

export type LeadUpdated =
  | { ok: true; updated: Updated }
  | { ok: false; reason: "NOT_FOUND" | "CONFLICT" | "NOT_A_WEBSITE" }

type Fields = Pick<StoredLead, "name" | "kind" | "website" | "hasNoWebsite">

/** Of the site it is given: `own` is that one, `asked` also every other
 *  spelling, for who asked to be deleted. */
type SiteHashes = { own: string[]; asked: string[] }
const NONE: SiteHashes = { own: [], asked: [] }

function hashesOfSite(hashOf: HashOf, website: string): SiteHashes {
  const site = siteKey(website)
  const spellings = sitesAround(website).flatMap(spellingsOf)
  return {
    own: site ? [hashOf(site)] : [],
    asked: [...new Set(spellings.map(hashOf))],
  }
}

export async function updateLead(
  { db, hashKey }: { db: Database; hashKey: HashKey },
  { leadId: asked, patch, expectedVersion }: z.output<typeof UpdateLead>
): Promise<LeadUpdated> {
  const website = patch.website && websiteOf(patch.website)
  if (patch.website && !website) return { ok: false, reason: "NOT_A_WEBSITE" }
  const given: Partial<Fields> = {
    ...(patch.name !== undefined && { name: LeadName.parse(patch.name) }),
    ...(patch.kind !== undefined && { kind: patch.kind }),
    // Taken away is more than empty: no source may fill it again.
    ...(website !== undefined && { website, hasNoWebsite: website === null }),
  }
  const siteHashes = website ? hashesOfSite(hashWith(hashKey), website) : NONE
  const { leadId, fields, questions, ...answer } = await onceMoreIfSecond(
    db,
    "leads.update",
    (tx) => update(tx, { leadId: asked, given, siteHashes, expectedVersion })
  )
  if (answer.ok && answer.updated.result === "deleted-on-request")
    log.info("leads.update.refused", { leadId: asked, reason: "on-request" })
  if (leadId) {
    log.info("leads.lead.updated", { leadId, fields })
    logAsked(leadId, questions ?? [])
  }
  return answer
}

async function update(
  tx: Queries,
  {
    leadId: asked,
    given,
    siteHashes,
    expectedVersion,
  }: {
    leadId: LeadId
    given: Partial<Fields>
    siteHashes: SiteHashes
    expectedVersion: number
  }
): Promise<
  LeadUpdated & { leadId?: LeadId; fields?: string[]; questions?: Question[] }
> {
  await lockHashes(tx, siteHashes.asked)
  const lead = await lockLead(tx, asked)
  if (!lead) return { ok: false, reason: "NOT_FOUND" }
  if (lead.version !== expectedVersion) return { ok: false, reason: "CONFLICT" }
  const leadId = lead.id
  const saved = (version: number): LeadUpdated => ({
    ok: true,
    updated: { result: "saved", version },
  })
  const after = { ...lead, ...given }
  const isOther = (field: keyof Fields) => after[field] !== lead[field]
  const isOtherSite = isOther("website") || isOther("hasNoWebsite")
  const fields = [
    ...(["name", "kind"] as const).filter(isOther),
    ...(isOtherSite ? ["website"] : []),
  ]
  if (fields.length === 0) return saved(lead.version)

  const tombstones = await readTombstones(tx, siteHashes.asked)
  if (isOtherSite && isOnRequest(tombstones))
    return { ok: true, updated: { result: "deleted-on-request" } }
  // All of them, not only the five that are shown.
  const canAsk = isOther("name") || isOtherSite
  const before = canAsk ? await askedOf(tx, leadId) : []
  if (isOtherSite) {
    const other = await changeSite(tx, lead, after.website)
    if (other)
      return { ok: true, updated: { result: "website-taken", leadId: other } }
  }
  // It is this one's now, so its sources may bring it again.
  if (tombstones.length > 0) await removeTombstones(tx, siteHashes.own)
  if (isOther("name")) await addNameHint(tx, leadId, after.name)
  const version = lead.version + 1
  await tx
    .update(leads)
    .set({ ...given, version, changedAt: changedNow })
    .where(eq(leads.id, leadId))
  const now = canAsk ? await questionsOf(tx, leadId) : []
  const questions = now.filter(
    ({ otherId }) => !before.some((one) => one.otherId === otherId)
  )
  return { ...saved(version), leadId, fields, questions }
}

/** The lead is recognised by its new site, and any before only makes a
 *  question. What else it is recognised by stays. The other lead, when one has
 *  that site already: then nothing was written. */
async function changeSite(
  tx: Queries,
  lead: StoredLead,
  website: string | null
): Promise<LeadId | undefined> {
  const before = lead.website ? siteKey(lead.website) : null
  const next = website ? siteKey(website) : null
  if (next) {
    const taken = await knownBy(tx, next)
    if (taken && taken.leadId !== lead.id) {
      // Only another page of a site that both have already.
      if (before?.type === next.type && before.value === next.value) return
      return taken.leadId
    }
    if (!taken) {
      const cameWithId = await whoseSite(tx, lead.id, next)
      await makeIdentity(tx, { leadId: lead.id, cameWithId }, next)
    }
  }
  // Not only the one it shows: a source may have said another meanwhile. But
  // what a joined lead came with is still a site of theirs.
  await tx
    .update(leadKeys)
    .set({ isIdentity: false })
    .where(
      and(
        eq(leadKeys.leadId, lead.id),
        or(
          eq(leadKeys.cameWithId, lead.id),
          before ? isKey(before) : undefined
        ),
        inArray(leadKeys.type, ["domain", "page"]),
        next ? not(isKey(next)) : undefined
      )
    )
}

async function addNameHint(tx: Queries, leadId: LeadId, name: string) {
  const value = tidyName(name)
  if (!value) return
  await tx
    .insert(leadKeys)
    .values({
      type: "name",
      value,
      isIdentity: false,
      leadId,
      cameWithId: leadId,
    })
    .onConflictDoNothing()
}
