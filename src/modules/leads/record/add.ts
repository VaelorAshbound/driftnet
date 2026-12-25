// The owner adds a lead (SPEC-leads L2): a sighting like any other, and the
// source is the owner.
import type { z } from "zod"
import { claim, type Claim, log } from "#/modules/foundation"
import {
  Added,
  type AddLead,
  type LeadId,
  type LeadStatus,
} from "../contract.ts"
import type { Database, Queries } from "../db.ts"
import { keysOf } from "../identity/keys.ts"
import { siteKey, websiteOf } from "../identity/website.ts"
import { lockLead, saveMove } from "../status/move.ts"
import {
  addTo,
  findLead,
  insertSighting,
  makeLead,
  onceMoreIfSecond,
} from "./record.ts"
import { type Sighting, SightingInput, type Source } from "./sighting.ts"

export const BY_HAND: Source = { id: "leads.by-hand", name: "Added by hand" }

export type LeadAdded =
  | { ok: true; added: Added }
  | { ok: false; reason: "NOT_A_WEBSITE" }
  | Extract<Claim, { ok: false }>

/** Sent twice it adds once: `entryId` is the form's, the same for a retry. */
export async function addLead(
  db: Database,
  entry: z.output<typeof AddLead>
): Promise<LeadAdded> {
  const { entryId, name } = entry
  const website =
    entry.website === undefined ? undefined : websiteOf(entry.website)
  if (website === null) return { ok: false, reason: "NOT_A_WEBSITE" }
  const sighting = SightingInput.parse({
    itemId: entryId,
    seenAt: new Date(),
    kind: "business",
    name: name ?? (website && nameOf(website)),
    website,
    facts: { type: "by-hand" },
  })
  const { isReplay, ...answer } = await onceMoreIfSecond(
    db,
    "leads.add",
    (tx) => add(tx, entry, sighting)
  )
  if (answer.ok && !isReplay) {
    const { leadId, result } = answer.added
    log.info("leads.lead.added", { leadId, result })
    if (result === "was-dismissed") {
      log.info("leads.lead.moved", {
        leadId,
        from: "dismissed",
        to: "new",
        by: "owner",
      })
    }
  }
  return answer
}

/** Until somebody gives it a better one. */
function nameOf(website: string): string {
  const key = siteKey(website)
  if (key?.type === "domain") return key.value
  const { hostname, pathname } = new URL(website)
  return `${hostname}${pathname}`.replace(/^www\./, "").replace(/\/$/, "")
}

async function add(
  tx: Queries,
  { entryId, website, name }: z.output<typeof AddLead>,
  sighting: Sighting
): Promise<LeadAdded & { isReplay?: true }> {
  const claimed = await claim(tx, {
    scope: "leads.add",
    key: entryId,
    payload: { website, name },
  })
  if (!claimed.ok) return claimed
  if (claimed.replayed)
    return { ok: true, added: Added.parse(claimed.result), isReplay: true }

  const keys = keysOf(BY_HAND, sighting)
  const known = await findLead(tx, BY_HAND, entryId, keys)
  const leadId = known?.id ?? (await makeLead(tx, sighting, keys))
  const result = resultFor(known?.status)
  if (result === "was-dismissed") await bringBack(tx, leadId)
  // A claim is kept for 30 days, and this one can come again after them.
  if (!known?.isByItem) await insertSighting(tx, leadId, BY_HAND, sighting)
  await addTo(tx, leadId, sighting, keys, true)

  await claimed.finish({ result, leadId })
  return { ok: true, added: { result, leadId } }
}

function resultFor(known: LeadStatus | undefined): Added["result"] {
  if (!known) return "added"
  return known === "dismissed" ? "was-dismissed" : "known"
}

async function bringBack(tx: Queries, leadId: LeadId) {
  const lead = await lockLead(tx, leadId)
  if (!lead) throw new Error("the lead is locked, and gone")
  await saveMove(tx, lead, { to: "new", by: "owner", at: new Date() })
}
