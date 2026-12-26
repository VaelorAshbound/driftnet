// The owner adds a lead (SPEC-leads L2): a sighting like any other, and the
// source is the owner.
import { domainToUnicode } from "node:url"
import type { z } from "zod"
import { newId } from "#/lib/ids.ts"
import { claim, type Claim, log } from "#/modules/foundation"
import { Added, type AddLead, type LeadId, type NoteId } from "../contract.ts"
import type { Database, Queries } from "../db.ts"
import { type HashKey, type HashOf, hashWith } from "../forget/hash.ts"
import {
  hashesOf,
  isOnRequest,
  lockHashes,
  readTombstones,
  removeTombstones,
} from "../forget/tombstones.ts"
import { keysOf } from "../identity/keys.ts"
import { siteKey, websiteOf } from "../identity/website.ts"
import { lockLead, onceMoreIfSecond, stayedOf } from "../lock.ts"
import { insertNote, isFull } from "../notes/notes.ts"
import { logAsked, type Question } from "../same/questions.ts"
import { saveMove } from "../status/move.ts"
import { addTo, findLead, insertSighting, makeLead } from "./record.ts"
import { type Sighting, SightingInput, type Source } from "./sighting.ts"

export const BY_HAND: Source = { id: "leads.by-hand", name: "Added by hand" }

export type LeadAdded =
  | { ok: true; added: Added }
  | { ok: false; reason: "NOT_A_WEBSITE" | "TOO_MANY" }
  | Extract<Claim, { ok: false }>

/** Sent twice it adds once: `entryId` is the form's, the same for a retry. */
export async function addLead(
  { db, hashKey }: { db: Database; hashKey: HashKey },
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
  const hashOf = hashWith(hashKey)
  const { isReplay, isMoved, noteId, asked, ...answer } =
    await onceMoreIfSecond(db, "leads.add", (tx) =>
      add(tx, hashOf, entry, sighting)
    )
  if (!answer.ok || isReplay) return answer
  const { added } = answer
  if (added.result === "deleted-on-request") {
    log.info("leads.add.refused", { reason: "on-request" })
    return answer
  }
  const { leadId, result } = added
  log.info("leads.lead.added", { leadId, result })
  logAsked(leadId, asked ?? [])
  if (noteId) log.info("leads.note.saved", { leadId, noteId })
  if (isMoved) {
    log.info("leads.lead.moved", {
      leadId,
      from: "dismissed",
      to: "new",
      by: "owner",
    })
  }
  return answer
}

/** Until somebody gives it a better one. */
function nameOf(website: string): string {
  const key = siteKey(website)
  if (key?.type === "domain") return domainToUnicode(key.value) || key.value
  const { hostname, pathname, searchParams } = new URL(website)
  const page = `${hostname}${pathname}`.replace(/^www\./, "").replace(/\/$/, "")
  // facebook.com/profile.php says nothing without it.
  const id = pathname.endsWith(".php") && searchParams.get("id")
  return id ? `${page}?id=${id}` : page
}

async function add(
  tx: Queries,
  hashOf: HashOf,
  { entryId, website, name, note }: z.output<typeof AddLead>,
  sighting: Sighting
): Promise<
  LeadAdded & {
    isReplay?: true
    isMoved?: boolean
    noteId?: NoteId | undefined
    asked?: Question[]
  }
> {
  // With the key: a claim outlives a lead that was deleted, and a plain hash of
  // a website is found by trying them.
  const typed = JSON.stringify([website, name, note])
  const claimed = await claim(tx, {
    scope: "leads.add",
    key: entryId,
    payload: hashOf({ type: "entry", value: typed }),
  })
  if (!claimed.ok) return claimed
  if (claimed.replayed) {
    const added = Added.parse(claimed.result)
    if (added.result !== "deleted-on-request") {
      // It may have been joined into another one since.
      const [stayed] = await stayedOf(tx, added.leadId)
      if (stayed) added.leadId = stayed.id
    }
    return { ok: true, added, isReplay: true }
  }

  const keys = keysOf(BY_HAND, sighting)
  const { all: hashes, asked: askedFor } = hashesOf(
    hashOf,
    BY_HAND,
    sighting,
    keys
  )
  await lockHashes(tx, askedFor)
  const found = await readTombstones(tx, askedFor)
  if (isOnRequest(found)) {
    const added: Added = { result: "deleted-on-request" }
    await claimed.finish(added)
    return { ok: true, added }
  }
  const known = await findLead(tx, BY_HAND, entryId, keys)
  const tombstones = found.filter(({ hash }) => hashes.includes(hash))
  // A claim is kept for 30 days, and an old form can come again after them.
  if (known?.isByItem) {
    const added: Added = { result: "known", leadId: known.leadId }
    await claimed.finish(added)
    return { ok: true, added, isReplay: true }
  }
  if (note && known && (await isFull(tx, known.leadId))) {
    await claimed.release()
    return { ok: false, reason: "TOO_MANY" }
  }
  const place = known ?? (await makeLead(tx, sighting, keys))
  const { leadId } = place
  // The owner wants them again, so their sources may bring them too.
  if (tombstones.length > 0) await removeTombstones(tx, hashes)
  const isMoved = known?.status === "dismissed"
  if (isMoved) await bringBack(tx, leadId)
  const wasDismissed =
    isMoved || tombstones.some(({ reason }) => reason === "dismissed")
  const otherwise = known ? "known" : "added"
  const result = wasDismissed ? "was-dismissed" : otherwise
  await insertSighting(tx, place, BY_HAND, sighting)
  const asked = await addTo(tx, place, sighting, keys, true)
  const noteId = note ? newId<"Note">() : undefined
  if (note && noteId) await insertNote(tx, leadId, { noteId, text: note })

  await claimed.finish({ result, leadId })
  return { ok: true, added: { result, leadId }, isMoved, noteId, asked }
}

async function bringBack(tx: Queries, leadId: LeadId) {
  const lead = await lockLead(tx, leadId)
  if (!lead) throw new Error("the lead is locked, and gone")
  await saveMove(tx, lead, { to: "new", by: "owner", at: new Date() })
}
