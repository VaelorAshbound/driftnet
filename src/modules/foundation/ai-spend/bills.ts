// What isn't AI and costs money (SPEC-foundation C4, ADR 0012).
import type { AuthDatabase } from "../auth/adapter.ts"
import { timedQuery } from "../db.ts"
import { log } from "../log.ts"
import { spendEntries } from "../schema.ts"
import { centsOf, microsOf } from "./money.ts"

export type Bill = {
  service: (typeof spendEntries.$inferInsert)["service"]
  /** May be a part of one: a mail costs less. */
  cents: number
  idempotencyKey: string
  note?: string
}

/** For everything that costs money and isn't AI: counted, never stopped. */
export async function recordSpend(
  db: AuthDatabase,
  { service, cents, idempotencyKey, note }: Bill
): Promise<void> {
  if (!Number.isFinite(cents) || cents < 0)
    throw new RangeError(`${service}: it costs nothing or more`)
  const recorded = await timedQuery("spend.ledger.record", () =>
    db
      .insert(spendEntries)
      .values({
        service,
        key: idempotencyKey,
        status: "settled",
        micros: microsOf(cents),
        note,
        settledAt: new Date(),
      })
      .onConflictDoNothing()
      .returning({ id: spendEntries.id })
  )
  if (recorded.length > 0)
    log.info("spend.bill.recorded", {
      service,
      costCents: centsOf(microsOf(cents)),
    })
}
