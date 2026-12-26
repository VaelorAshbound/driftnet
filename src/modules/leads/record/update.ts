// The owner corrects a lead (SPEC-leads L2, `lead.update`).
import { and, eq, inArray, not, sql } from "void/db"
import type { z } from "zod"
import { log } from "#/modules/foundation"
import { changedNow } from "../changed.ts"
import type { LeadId, Updated, UpdateLead } from "../contract.ts"
import type { Database, Queries } from "../db.ts"
import { tidyName } from "../identity/name.ts"
import { siteKey, type SiteKey, websiteOf } from "../identity/website.ts"
import {
  askedOf,
  logAsked,
  type Question,
  questionsOf,
} from "../same/questions.ts"
import { leadKeys, leads } from "../schema.ts"
import { lockLead } from "../status/move.ts"
import { CameSecond, onceMoreIfSecond } from "./record.ts"
import { LeadName } from "./sighting.ts"

export type LeadUpdated =
  | { ok: true; updated: Updated }
  | { ok: false; reason: "NOT_FOUND" | "CONFLICT" | "NOT_A_WEBSITE" }

type StoredLead = typeof leads.$inferSelect
type Fields = Pick<StoredLead, "name" | "kind" | "website" | "hasNoWebsite">

export async function updateLead(
  db: Database,
  { leadId, patch, expectedVersion }: z.output<typeof UpdateLead>
): Promise<LeadUpdated> {
  const website = patch.website && websiteOf(patch.website)
  if (patch.website && !website) return { ok: false, reason: "NOT_A_WEBSITE" }
  const given: Partial<Fields> = {
    ...(patch.name !== undefined && { name: LeadName.parse(patch.name) }),
    ...(patch.kind !== undefined && { kind: patch.kind }),
    // Taken away is more than empty: no source may fill it again.
    ...(website !== undefined && { website, hasNoWebsite: website === null }),
  }
  const { fields, asked, ...answer } = await onceMoreIfSecond(
    db,
    "leads.update",
    (tx) => update(tx, { leadId, given, expectedVersion })
  )
  if (fields) log.info("leads.lead.updated", { leadId, fields })
  if (asked) logAsked(leadId, asked)
  return answer
}

async function update(
  tx: Queries,
  {
    leadId,
    given,
    expectedVersion,
  }: { leadId: LeadId; given: Partial<Fields>; expectedVersion: number }
): Promise<LeadUpdated & { fields?: string[]; asked?: Question[] }> {
  const lead = await lockLead(tx, leadId)
  if (!lead) return { ok: false, reason: "NOT_FOUND" }
  if (lead.version !== expectedVersion) return { ok: false, reason: "CONFLICT" }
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

  // All of them, not only the five that are shown.
  const before = await askedOf(tx, leadId)
  if (isOtherSite) {
    const other = await changeSite(tx, lead, after.website)
    if (other)
      return { ok: true, updated: { result: "website-taken", leadId: other } }
  }
  if (isOther("name")) await addNameHint(tx, leadId, after.name)
  const version = lead.version + 1
  await tx
    .update(leads)
    .set({ ...given, version, changedAt: changedNow })
    .where(eq(leads.id, leadId))
  const asked = (await questionsOf(tx, leadId)).filter(
    ({ otherId }) => !before.some((one) => one.otherId === otherId)
  )
  return { ...saved(version), fields, asked }
}

const isKey = ({ type, value }: SiteKey) =>
  sql`(${leadKeys.type} = ${type} and ${leadKeys.value} = ${value})`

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
    const [taken] = await tx
      .select({ leadId: leadKeys.leadId })
      .from(leadKeys)
      .where(and(isKey(next), leadKeys.isIdentity))
    if (taken && taken.leadId !== lead.id) {
      // Only another page of a site that both have already.
      if (before?.type === next.type && before.value === next.value) return
      return taken.leadId
    }
    if (!taken) await makeIdentity(tx, lead.id, next)
  }
  // Not only the one it shows: a source may have said another meanwhile.
  await tx
    .update(leadKeys)
    .set({ isIdentity: false })
    .where(
      and(
        eq(leadKeys.leadId, lead.id),
        inArray(leadKeys.type, ["domain", "page"]),
        next ? not(isKey(next)) : undefined
      )
    )
}

/** The index decides, not the look before: a source may have found that site
 *  in the same moment. */
async function makeIdentity(tx: Queries, leadId: LeadId, key: SiteKey) {
  await tx
    .delete(leadKeys)
    .where(
      and(
        eq(leadKeys.cameWithId, leadId),
        isKey(key),
        eq(leadKeys.isIdentity, false)
      )
    )
  const mine = await tx
    .insert(leadKeys)
    .values({ ...key, isIdentity: true, leadId, cameWithId: leadId })
    .onConflictDoNothing()
    .returning({ id: leadKeys.id })
  if (mine.length === 0) throw new CameSecond()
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
