// Who a site belongs to: what a lead is recognised by, once it is in the
// database. What makes a key is in identity/.
import { and, eq, sql } from "void/db"
import type { Queries } from "../db.ts"
import { siteKey, type SiteKey } from "../identity/website.ts"
import { CameSecond } from "../lock.ts"
import { leadJoins, leadKeys, leads, type LeadId } from "../schema.ts"

/** Whose a row is, and whose it was before any join: the lead that its item or
 *  its key belongs to. Taking leads apart puts it back there. */
export type Place = { leadId: LeadId; cameWithId: LeadId }

export const isKey = ({ type, value }: SiteKey) =>
  sql`(${leadKeys.type} = ${type} and ${leadKeys.value} = ${value})`

/** Who is recognised by this site. */
export async function knownBy(
  tx: Queries,
  site: SiteKey
): Promise<Place | undefined> {
  const [known] = await tx
    .select({ leadId: leadKeys.leadId, cameWithId: leadKeys.cameWithId })
    .from(leadKeys)
    .where(and(isKey(site), leadKeys.isIdentity))
  return known
}

/** Only true for as long as the lead is locked. findLead can't tell: what it
 *  reads beside the lead is from before it waited for the lock. */
export async function hasIdentity(
  tx: Queries,
  { cameWithId }: Place
): Promise<boolean> {
  const [identity] = await tx
    .select({ id: leadKeys.id })
    .from(leadKeys)
    .where(and(eq(leadKeys.cameWithId, cameWithId), leadKeys.isIdentity))
    .limit(1)
  return identity !== undefined
}

/** Of the first that came with it, unless the lead showed it before any was
 *  joined into it: taken apart, that one is recognised by it again. */
export async function whoseSite(
  tx: Queries,
  leadId: LeadId,
  site: SiteKey
): Promise<LeadId> {
  const hints = await tx
    .select({ id: leadKeys.cameWithId, website: leads.website })
    .from(leadKeys)
    .innerJoin(leads, eq(leads.id, leadKeys.cameWithId))
    .leftJoin(leadJoins, eq(leadJoins.leadId, leads.id))
    .where(and(eq(leadKeys.leadId, leadId), isKey(site)))
    .orderBy(leadJoins.joinedAt)
  const [first] = await tx
    .select({ website: leadJoins.website })
    .from(leadJoins)
    .where(eq(leadJoins.intoId, leadId))
    .orderBy(leadJoins.joinedAt)
    .limit(1)
  if (isPageOf(first?.website, site)) return leadId
  return hints.find(({ website }) => isPageOf(website, site))?.id ?? leadId
}

export function isPageOf(website: string | null | undefined, site: SiteKey) {
  const its = website ? siteKey(website) : null
  return its?.type === site.type && its.value === site.value
}

/** The index decides, not the look before: a source may have found that site
 *  in the same moment. */
export async function makeIdentity(
  tx: Queries,
  { leadId, cameWithId }: Place,
  key: SiteKey
) {
  await tx
    .delete(leadKeys)
    .where(
      and(
        eq(leadKeys.cameWithId, cameWithId),
        isKey(key),
        eq(leadKeys.isIdentity, false)
      )
    )
  const mine = await tx
    .insert(leadKeys)
    .values({ ...key, isIdentity: true, wasSite: true, leadId, cameWithId })
    .onConflictDoNothing()
    .returning({ id: leadKeys.id })
  if (mine.length === 0) throw new CameSecond()
}
