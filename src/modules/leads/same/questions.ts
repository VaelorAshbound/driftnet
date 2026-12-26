// "Is this the same?" (SPEC-leads, "Who is who"). Never stored: two leads
// that share a key are asked about for as long as they do, unless the owner
// said no.
import {
  and,
  desc,
  eq,
  exists,
  inArray,
  min,
  ne,
  not,
  or,
  type SQL,
  sql,
} from "void/db"
import { alias, type AnyPgColumn } from "void/schema-pg"
import { log } from "#/modules/foundation"
import type { LeadId, QuestionReason } from "../contract.ts"
import type { Database, Queries } from "../db.ts"
import { compare } from "../identity/keys.ts"
import { lockBoth, onceMoreIfSecond } from "../lock.ts"
import { leadKeys, leadNotSame } from "../schema.ts"

type Reads = Pick<Queries, "select">

export type Question = { otherId: LeadId; because: QuestionReason[] }

const MOST_QUESTIONS = 5

const mine = alias(leadKeys, "mine")
const theirs = alias(leadKeys, "theirs")

const hasSite = (db: Reads, leadId: AnyPgColumn) => {
  const site = alias(leadKeys, "site")
  return exists(
    db
      .select({ id: site.id })
      .from(site)
      .where(
        and(
          eq(site.leadId, leadId),
          site.isIdentity,
          inArray(site.type, ["domain", "page"])
        )
      )
  )
}

/** What `compare` says of two leads, for the database to pick them. */
const isReason = (db: Reads) =>
  or(
    inArray(mine.type, ["email", "profile"]),
    and(
      inArray(mine.type, ["domain", "page"]),
      ne(mine.isIdentity, theirs.isIdentity)
    ),
    and(
      inArray(mine.type, ["name", "board"]),
      not(and(hasSite(db, mine.leadId), hasSite(db, theirs.leadId)) as SQL)
    )
  )

/** The keys that make a question of this lead. */
export const askedOf = (db: Reads, leadId: LeadId | AnyPgColumn) =>
  db
    .select({ otherId: theirs.leadId })
    .from(mine)
    .innerJoin(
      theirs,
      and(
        eq(theirs.type, mine.type),
        eq(theirs.value, mine.value),
        ne(theirs.leadId, mine.leadId)
      )
    )
    .where(
      and(
        eq(mine.leadId, leadId),
        isReason(db),
        not(
          exists(
            db
              .select({ leadId: leadNotSame.leadId })
              .from(leadNotSame)
              .where(
                or(
                  and(
                    eq(leadNotSame.leadId, mine.leadId),
                    eq(leadNotSame.otherId, theirs.leadId)
                  ),
                  and(
                    eq(leadNotSame.leadId, theirs.leadId),
                    eq(leadNotSame.otherId, mine.leadId)
                  )
                )
              )
          )
        )
      )
    )
    .$dynamic()

/** At most five: the surest first, then the newest lead. */
export async function questionsOf(
  db: Reads,
  leadId: LeadId,
  { onlyNew = false } = {}
): Promise<Question[]> {
  const others = await askedOf(db, leadId)
    .groupBy(theirs.leadId)
    .having(onlyNew ? isWrittenNow : undefined)
    .orderBy(
      min(
        sql`array_position(array['profile', 'email', 'domain'], replace(${mine.type}, 'page', 'domain'))`
      ),
      desc(theirs.leadId)
    )
    .limit(MOST_QUESTIONS)
  if (others.length === 0) return []
  const ids = others.map(({ otherId }) => otherId)
  const keys = await db
    .select({
      leadId: leadKeys.leadId,
      type: leadKeys.type,
      value: leadKeys.value,
      isIdentity: leadKeys.isIdentity,
    })
    .from(leadKeys)
    .where(inArray(leadKeys.leadId, [leadId, ...ids]))
  const keysOf = (id: LeadId) => keys.filter((key) => key.leadId === id)
  return ids.flatMap((otherId) => {
    const because = compare(keysOf(leadId), keysOf(otherId))
    // Joined, or changed, between the two reads.
    return because === "same" || because.length === 0
      ? []
      : [{ otherId, because }]
  })
}

/** Each key that asks was written by this transaction: before it, there was
 *  no question. */
const isWrittenNow = sql`bool_and(${mine}.xmin = pg_current_xact_id()::xid)`

/** After the transaction: one that starts over asks nothing. */
export function logAsked(leadId: LeadId, questions: readonly Question[]) {
  for (const { otherId, because } of questions)
    log.info("leads.question.asked", { leadId, otherId, because })
}

export type Refused =
  | { ok: true; changed: boolean }
  | { ok: false; reason: "NOT_FOUND" }

/** They are two: never asked again. */
export async function refuse(
  db: Database,
  { leadId, otherId }: { leadId: LeadId; otherId: LeadId }
): Promise<Refused> {
  const { pair, ...refused } = await onceMoreIfSecond(
    db,
    "leads.refuse",
    async (tx): Promise<Refused & { pair?: [LeadId, LeadId] }> => {
      const both = await lockBoth(tx, leadId, otherId)
      // As the database sorts them.
      const [one, two] = both.toSorted((a, b) => (a.id < b.id ? -1 : 1))
      if (!one) return { ok: false, reason: "NOT_FOUND" }
      if (!two) return { ok: true, changed: false }
      const said = await tx
        .insert(leadNotSame)
        .values({
          leadId: one.id,
          otherId: two.id,
          cameWithId: one.id,
          otherCameWithId: two.id,
        })
        .onConflictDoNothing()
        .returning({ leadId: leadNotSame.leadId })
      if (said.length === 0) return { ok: true, changed: false }
      return { ok: true, changed: true, pair: [one.id, two.id] }
    }
  )
  if (pair)
    log.info("leads.question.refused", { leadId: pair[0], otherId: pair[1] })
  return refused
}
