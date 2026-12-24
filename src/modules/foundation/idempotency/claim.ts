// (Trying the mutation test.) Work that must happen once, however often it is asked for (SPEC-foundation
// C0, "Idempotency"). The unique (scope, key) in Postgres picks the winner;
// reading first and then writing would let two through.
//
//   const claimed = await claim(db, { scope, key, payload })
//   if (!claimed.ok) return claimed
//   if (claimed.replayed) return claimed.result
//   … do the work …
//   await claimed.finish({ messageId })
//
// Work that stops halfway stays claimed, so a retry gets CONFLICT: nobody
// knows whether it happened, and doing it twice is what this prevents.
import { and, eq, type SQL } from "void/db"
import type { PgDatabase, PgQueryResultHKT } from "void/schema-pg"
import { hex } from "#/lib/hex.ts"
import { uuidv7 } from "#/lib/uuidv7.ts"
import { timedQuery } from "../db.ts"
import { log } from "../log.ts"
import { idempotencyKeys } from "../schema.ts"

type Json = string | number | boolean | null | Json[] | JsonObject
type JsonObject = { [field: string]: Json | undefined }

/** `db`, or a transaction, when the work is only writes in that same
 *  transaction: a rollback undoes the claim as well, and an email that was
 *  sent meanwhile would be sent again. */
type Database = Pick<
  PgDatabase<PgQueryResultHKT>,
  "insert" | "select" | "update" | "delete"
>

export type Intent = {
  /** What kind of work, in fixed words such as `foundation.notify`: it is
   *  logged. */
  scope: string
  /** From the intent, never the attempt: `notify:v1:draft-batch:2026-12-12`. */
  key: string
  /** What the work is given. The same key with another payload is refused. */
  payload: Json
}

export type Claim =
  | {
      ok: true
      replayed: false
      /** The work is done. A retry gets this result: ids, no personal data. */
      finish: (result: JsonObject) => Promise<void>
      /** The work surely didn't happen: a retry may do it. */
      release: () => Promise<void>
    }
  | { ok: true; replayed: true; result: unknown }
  | { ok: false; reason: "CONFLICT" | "IDEMPOTENCY_KEY_REUSED" }

/** The same for the same payload, whatever the order of its fields. */
async function hashOf(payload: Json): Promise<string> {
  const text = JSON.stringify(payload, (_, value: Json) =>
    value !== null && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(
          Object.entries(value).toSorted(([a], [b]) => (a < b ? -1 : 1))
        )
      : value
  )
  const bytes = new TextEncoder().encode(text)
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)))
}

/** What the winner gets: the two ways to settle its claim, once. */
function winner(db: Database, scope: string, mine: SQL | undefined): Claim {
  const inFlight = and(mine, eq(idempotencyKeys.state, "in-flight"))
  const returned = { key: idempotencyKeys.key }
  async function settle(
    how: "finish" | "release",
    run: () => Promise<unknown[]>
  ) {
    const settled = await timedQuery(`foundation.idempotency.${how}`, run)
    if (settled.length === 0)
      throw new Error(`${scope}: this claim is already finished or released`)
  }
  return {
    ok: true,
    replayed: false,
    finish: (result) =>
      settle("finish", async () =>
        db
          .update(idempotencyKeys)
          .set({ state: "done", result })
          .where(inFlight)
          .returning(returned)
      ),
    release: () =>
      settle("release", async () =>
        db.delete(idempotencyKeys).where(inFlight).returning(returned)
      ),
  }
}

export async function claim(
  db: Database,
  { scope, key, payload }: Intent
): Promise<Claim> {
  const claimId = uuidv7()
  const payloadHash = await hashOf(payload)
  const thisKey = and(
    eq(idempotencyKeys.scope, scope),
    eq(idempotencyKeys.key, key)
  )

  const inserted = await timedQuery("foundation.idempotency.claim", () =>
    db
      .insert(idempotencyKeys)
      .values({ scope, key, claimId, payloadHash })
      .onConflictDoNothing()
      .returning({ key: idempotencyKeys.key })
  )
  if (inserted.length > 0)
    return winner(db, scope, and(thisKey, eq(idempotencyKeys.claimId, claimId)))

  const [earlier] = await timedQuery("foundation.idempotency.read", () =>
    db
      .select({
        payloadHash: idempotencyKeys.payloadHash,
        state: idempotencyKeys.state,
        result: idempotencyKeys.result,
      })
      .from(idempotencyKeys)
      .where(thisKey)
  )
  if (earlier && earlier.payloadHash !== payloadHash) {
    log.warn("foundation.idempotency.key-reused", { scope })
    return { ok: false, reason: "IDEMPOTENCY_KEY_REUSED" }
  }
  if (earlier?.state === "done") {
    log.info("foundation.idempotency.replayed", { scope })
    return { ok: true, replayed: true, result: earlier.result }
  }
  // Being done now, or given back since the insert: try again later.
  log.info("foundation.idempotency.conflict", { scope })
  return { ok: false, reason: "CONFLICT" }
}
