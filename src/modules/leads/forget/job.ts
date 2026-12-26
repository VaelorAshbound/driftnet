// Every night: a new lead that nobody did anything with goes after two months,
// a dismissed one that nobody wrote to after one (SPEC-leads, "The two months,
// and deleting").
import { and, asc, gt, inArray, isNull, lt, or } from "void/db"
import { z } from "zod"
import { defineJob, log, timedQuery } from "#/modules/foundation"
import type { LeadId } from "../contract.ts"
import type { Database, Queries } from "../db.ts"
import { OLDEST_FIRST, onceMoreIfSecond } from "../lock.ts"
import { leadNotes, leads } from "../schema.ts"
import { type HashKey, type HashOf, hashWith } from "./hash.ts"
import { daysBefore, isForgettable } from "./leaves.ts"
import { addTombstones, lockHashes, sureHashes } from "./tombstones.ts"

/** In one transaction: few round trips, and nobody waits long for it. */
const MOST_AT_ONCE = 250

type Gone = { new: number; dismissed: number }

/** `hashKey` is read when it runs. */
export const forgetLeads = (hashKey: HashKey) =>
  defineJob({
    id: "leads.forget",
    title: "Forget old leads",
    payload: z.object({}),
    maxAttempts: 3,
    timeoutSeconds: 300,
    schedule: { every: "day", hour: 4 },
    async run(_, { db, signal }) {
      const gone = await forgetOld({ db, hashKey, signal }, new Date())
      return { status: "done", summary: inWords(gone.new + gone.dismissed) }
    },
  })

export async function forgetOld(
  {
    db,
    hashKey,
    signal,
  }: { db: Database; hashKey: HashKey; signal: AbortSignal },
  now: Date
): Promise<Gone> {
  const hashOf = hashWith(hashKey)
  signal.throwIfAborted()
  const notes = await deleteRemovedNotes(db, now)
  const gone: Gone = { new: 0, dismissed: 0 }
  try {
    let ids = await readOld(db, now)
    while (ids.length > 0) {
      signal.throwIfAborted()
      const batch = ids
      const more = await onceMoreIfSecond(db, "leads.forget", (tx) =>
        forgetThese(tx, hashOf, batch, now)
      )
      gone.new += more.new
      gone.dismissed += more.dismissed
      ids = await readOld(db, now, batch.at(-1))
    }
  } catch (error) {
    // They are gone, and the next try counts only its own.
    log.warn("leads.forget.stopped", { ...gone, notes })
    throw error
  }
  log.info("leads.forget.finished", { ...gone, notes })
  return gone
}

function inWords(leadsGone: number) {
  if (leadsGone === 0) return "Nothing to forget."
  return `${leadsGone} ${leadsGone === 1 ? "lead" : "leads"} forgotten.`
}

/** After a day it can't be undone any more. */
async function deleteRemovedNotes(db: Queries, now: Date): Promise<number> {
  const deleted = await timedQuery("leads.forget.notes", () =>
    db
      .delete(leadNotes)
      .where(lt(leadNotes.removedAt, daysBefore(now, 1)))
      .returning({ id: leadNotes.id })
  )
  return deleted.length
}

/** Those after `last`: one that stays after all isn't asked about twice. */
async function readOld(db: Queries, now: Date, last?: LeadId) {
  const rows = await timedQuery("leads.forget.find", () =>
    db
      .select({ id: leads.id })
      .from(leads)
      .where(and(isForgettable(now), last ? gt(leads.id, last) : undefined))
      .orderBy(asc(leads.id))
      .limit(MOST_AT_ONCE)
  )
  return rows.map(({ id }) => id)
}

async function forgetThese(
  tx: Queries,
  hashOf: HashOf,
  ids: LeadId[],
  now: Date
): Promise<Gone> {
  const before = await sureHashes(tx, hashOf, ids)
  const locked = new Set(before.map(({ hash }) => hash))
  await lockHashes(tx, [...locked], { toDelete: true })
  const rows = await tx
    .select({
      id: leads.id,
      status: leads.status,
      mergedIntoId: leads.mergedIntoId,
    })
    .from(leads)
    .where(
      or(
        and(inArray(leads.id, ids), isForgettable(now)),
        inArray(leads.mergedIntoId, ids)
      )
    )
    .orderBy(...OLDEST_FIRST)
    .for("update")
  const old = rows.filter(({ mergedIntoId }) => mergedIntoId === null)
  const idsOf = (status: "new" | "dismissed") =>
    old.filter((row) => row.status === status).map(({ id }) => id)

  // Both only now: nobody can write a note, or find them, any more.
  const noted = await tx
    .select({ leadId: leadNotes.leadId })
    .from(leadNotes)
    .where(
      and(inArray(leadNotes.leadId, idsOf("new")), isNull(leadNotes.removedAt))
    )
  const hashes = await sureHashes(tx, hashOf, idsOf("dismissed"))
  // Found by something new in this moment: the next night.
  const late = hashes.filter(({ hash }) => !locked.has(hash))
  const stay = new Set([...noted, ...late].map(({ leadId }) => leadId))
  const leaves = (id: LeadId) => !stay.has(id)
  const fresh = idsOf("new").filter(leaves)
  const dismissed = idsOf("dismissed").filter(leaves)

  await tx.delete(leads).where(inArray(leads.id, [...fresh, ...dismissed]))
  await addTombstones(
    tx,
    hashes.filter(({ leadId }) => !stay.has(leadId)).map(({ hash }) => hash),
    "dismissed"
  )
  return { new: fresh.length, dismissed: dismissed.length }
}
