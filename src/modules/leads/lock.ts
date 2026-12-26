// How writes to a lead wait for each other (SPEC-leads L1). Each locks the
// lead first. Who waited for one that was joined or taken apart meanwhile
// holds the wrong one now, and starts over.
import { count, eq, inArray, sql } from "void/db"
import { alias } from "void/schema-pg"
import { DbQueryError, timedQuery } from "#/modules/foundation"
import type { LeadId } from "./contract.ts"
import type { Database, Queries } from "./db.ts"
import { leads } from "./schema.ts"

type Reads = Pick<Queries, "select">
export type StoredLead = typeof leads.$inferSelect

const MOST_TRIES = 10

/** Somebody else was first. It undoes the transaction, and isn't a failure. */
export class CameSecond extends Error {}

/** Two waited for each other, and Postgres undid this one. Rows that go with
 *  their lead are locked in no order of ours. */
const isDeadlock = (error: unknown) =>
  error instanceof DbQueryError && error.code === "40P01"

/** All of it or nothing. Who comes second starts over. */
export async function onceMoreIfSecond<T>(
  db: Database,
  /** In the log. */
  name: string,
  work: (tx: Queries) => Promise<T>
): Promise<T> {
  for (let tried = 1; ; tried += 1) {
    const done = await timedQuery(name, () =>
      db
        .transaction(async (tx) => ({ value: await work(tx) }))
        .catch((error: unknown) => {
          if (error instanceof CameSecond) return undefined
          throw error
        })
    ).catch((error: unknown) => {
      if (isDeadlock(error) && tried < MOST_TRIES) return undefined
      throw error
    })
    if (done) return done.value
    if (tried === MOST_TRIES)
      throw new Error("somebody else was first, each time")
    // Not all of them at the same moment again.
    const [some = 0] = crypto.getRandomValues(new Uint8Array(1))
    await new Promise((resolve) =>
      setTimeout(resolve, (some / 256) * tried * 10)
    )
  }
}

const asked = alias(leads, "asked")
const stayed = sql<LeadId>`coalesce(${asked.mergedIntoId}, ${asked.id})`

/** The lead that an id means now: a joined one is the lead it went into. */
export const stayedOf = (db: Reads, leadId: LeadId) =>
  db.select({ id: stayed }).from(asked).where(eq(asked.id, leadId))

const before = alias(leads, "before")

/** Joined or taken apart while this query waited for its lock: the row is as
 *  it is now, and what the query reads beside it is from before the wait. */
export const hasMovedOn = (db: Reads) =>
  sql<boolean>`(${leads.mergedIntoId} is not null or ${leads.takenApartAt} is distinct from ${db
    .select({ at: before.takenApartAt })
    .from(before)
    .where(eq(before.id, leads.id))})`

/** Until the transaction ends nobody else changes it. */
export async function lockLead(
  tx: Queries,
  leadId: LeadId,
  strength: "update" | "key share" = "update"
): Promise<StoredLead | undefined> {
  const [row] = await tx
    .select({ lead: leads, hasMovedOn: hasMovedOn(tx) })
    .from(leads)
    .where(eq(leads.id, stayedOf(tx, leadId)))
    .for(strength)
  if (row?.hasMovedOn) throw new CameSecond()
  return row?.lead
}

/** Everybody locks the older one first, or two could wait for each other. A
 *  lead that stayed is older than all that were joined into it. */
export const OLDEST_FIRST = [leads.createdAt, leads.id] as const

/** Both, the older one first. One when they are joined, none when one of them
 *  is gone. */
export async function lockBoth(
  tx: Queries,
  leadId: LeadId,
  otherId: LeadId
): Promise<StoredLead[]> {
  const isEither = inArray(asked.id, [leadId, otherId])
  const rows = await tx
    .select({ lead: leads, hasMovedOn: hasMovedOn(tx) })
    .from(leads)
    .where(
      inArray(leads.id, tx.select({ id: stayed }).from(asked).where(isEither))
    )
    .orderBy(...OLDEST_FIRST)
    .for("update")
  if (rows.some((row) => row.hasMovedOn)) throw new CameSecond()
  if (rows.length === 1 && leadId !== otherId) {
    const [known] = await tx
      .select({ leads: count() })
      .from(asked)
      .where(isEither)
    if (known?.leads !== 2) return []
  }
  return rows.map(({ lead }) => lead)
}

/** Those that were joined into it, once it is locked itself. */
export const lockJoined = (tx: Queries, stayedId: LeadId) =>
  tx
    .select()
    .from(leads)
    .where(eq(leads.mergedIntoId, stayedId))
    .orderBy(...OLDEST_FIRST)
    .for("update")
