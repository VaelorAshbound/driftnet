import { describe, expect, test } from "vite-plus/test"
import { freshDatabase } from "#test/support/database.ts"
import { captureLogs } from "#test/support/logs.ts"
import { spendEntries } from "../schema.ts"
import { recordSpend } from "./bills.ts"

async function ledger() {
  const db = await freshDatabase()
  const entries = () => db.select().from(spendEntries).orderBy(spendEntries.id)
  return { db, entries }
}

describe("a bill that isn't AI's", () => {
  test("is counted once, and to less than a cent", async () => {
    const logs = captureLogs()
    const { db, entries } = await ledger()
    const mail = {
      service: "email",
      cents: 0.04,
      idempotencyKey: "mail-1",
      note: "a first mail",
    } as const
    await recordSpend(db, mail)
    await recordSpend(db, mail)
    await recordSpend(db, { ...mail, service: "neon" })
    expect(await entries()).toMatchObject([
      { service: "email", status: "settled", micros: 400, note: mail.note },
      { service: "neon", micros: 400 },
    ])
    logs.expectLogged("spend.bill.recorded", { service: "email", costCents: 1 })
  })

  test.each([-1, Number.NaN, Number.POSITIVE_INFINITY])(
    "of %d cents is none",
    async (cents) => {
      const { db } = await ledger()
      const bill = { service: "other", cents, idempotencyKey: "a" } as const
      await expect(recordSpend(db, bill)).rejects.toThrow("nothing or more")
    }
  )
})
