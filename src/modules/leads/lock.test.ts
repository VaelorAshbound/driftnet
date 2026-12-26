import { describe, expect, test, vi } from "vite-plus/test"
import { captureLogs } from "../../../test/support/logs.ts"
import type { Database } from "./db.ts"
import { CameSecond, onceMoreIfSecond } from "./lock.ts"

/** What Drizzle makes of an error of the database. */
const refused = (code: string) =>
  new Error("Failed query", {
    cause: Object.assign(new Error("deadlock detected"), { code }),
  })

function failing(...errors: Error[]) {
  const transaction = vi.fn<() => Promise<unknown>>()
  for (const error of errors) transaction.mockRejectedValueOnce(error)
  transaction.mockResolvedValue({ value: "done" })
  const db = { transaction } as unknown as Database
  const work = onceMoreIfSecond(db, "leads.test", async () => "done")
  return { work, transaction }
}

describe("onceMoreIfSecond", () => {
  test("starts over when somebody else was first", async () => {
    const logs = captureLogs()
    const { work, transaction } = failing(new CameSecond(), new CameSecond())
    expect(await work).toBe("done")
    expect(transaction).toHaveBeenCalledTimes(3)
    // Nothing went wrong.
    expect(logs.lines).toEqual([])
  })

  test("and when the database ended it, because two waited for each other", async () => {
    const logs = captureLogs()
    const { work, transaction } = failing(refused("40P01"))
    expect(await work).toBe("done")
    expect(transaction).toHaveBeenCalledTimes(2)
    logs.expectLogged("foundation.db.failed", { code: "40P01" })
  })

  test("but not for ever", async () => {
    captureLogs()
    const { work, transaction } = failing(
      ...Array.from({ length: 10 }, () => refused("40P01"))
    )
    await expect(work).rejects.toMatchObject({ code: "40P01" })
    expect(transaction).toHaveBeenCalledTimes(10)
  })

  test("nor for anything else", async () => {
    captureLogs()
    const { work, transaction } = failing(refused("57014"))
    await expect(work).rejects.toMatchObject({ code: "57014" })
    expect(transaction).toHaveBeenCalledTimes(1)
  })
})
