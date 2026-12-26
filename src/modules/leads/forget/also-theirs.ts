// Before somebody who asked is deleted: which other leads have something of
// theirs? Those stay, and the owner would write to the same person again.
import { and, desc, eq, inArray, min, ne, or, sql } from "void/db"
import { timedQuery } from "#/modules/foundation"
import type { AlsoTheirs, LeadId } from "../contract.ts"
import type { Queries } from "../db.ts"
import { REASON_OF, REASONS } from "../identity/keys.ts"
import { spellingsOf } from "../identity/spellings.ts"
import { type RowDeps, withRows } from "../list/rows.ts"
import { readLead } from "../record/read.ts"
import { leadKeys } from "../schema.ts"
import { theirKeys } from "./erase.ts"

const MOST = 20

type Found = { ok: true; also: AlsoTheirs } | { ok: false; reason: "NOT_FOUND" }

export async function alsoTheirs(
  { db, sources }: RowDeps & { db: Queries },
  asked: LeadId
): Promise<Found> {
  const answer = await readLead(db, asked)
  if (!answer.ok) return answer
  const { leadId } = answer.lead
  const found = await timedQuery("leads.also-theirs", () =>
    othersWith(db, leadId)
  )
  const others = await withRows({ db, sources }, found.slice(0, MOST))
  return { ok: true, also: { others, hasMore: found.length > MOST } }
}

/** One more than are shown. The surest first, then the newest. */
async function othersWith(db: Queries, leadId: LeadId) {
  const keys = (await theirKeys(db, leadId)).flatMap(spellingsOf)
  if (keys.length === 0) return []
  const types = [...new Set(keys.map(({ type }) => type))]
  const rows = await db
    .select({
      otherId: leadKeys.leadId,
      types: sql<typeof types>`json_agg(distinct ${leadKeys.type})`,
    })
    .from(leadKeys)
    .where(
      and(
        ne(leadKeys.leadId, leadId),
        or(
          ...types.map((type) =>
            and(
              eq(leadKeys.type, type),
              inArray(
                leadKeys.value,
                keys.filter((key) => key.type === type).map((key) => key.value)
              )
            )
          )
        )
      )
    )
    .groupBy(leadKeys.leadId)
    .orderBy(
      min(sql`array_position(array['profile', 'email'], ${leadKeys.type})`),
      desc(leadKeys.leadId)
    )
    .limit(MOST + 1)
  return rows.map(({ otherId, types: shared }) => ({
    otherId,
    because: REASONS.filter((reason) =>
      shared.some((type) => REASON_OF[type] === reason)
    ),
  }))
}
