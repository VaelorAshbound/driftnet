import { createHash } from "node:crypto"
import { describe, expect, test } from "vite-plus/test"
import { freshDatabase } from "#test/support/database.ts"
import { captureLogs } from "#test/support/logs.ts"
import { idempotencyKeys } from "../schema.ts"
import { claim, type Claim } from "./claim.ts"

const reminder = {
  scope: "test.notify",
  key: "notify:v1:draft-batch:2026-12-12",
  payload: { batch: "b-1", drafts: 3 },
}

/** The claim, for the one who has to do the work. */
function won(claimed: Claim) {
  if (!claimed.ok || claimed.replayed) throw new Error("expected to win")
  return claimed
}

describe("claim", () => {
  test("the first one gets to do the work", async () => {
    const db = await freshDatabase()
    expect(await claim(db, reminder)).toMatchObject({
      ok: true,
      replayed: false,
    })
  })

  test("a second one while it is being done gets CONFLICT", async () => {
    const db = await freshDatabase()
    const logs = captureLogs()
    await claim(db, reminder)
    expect(await claim(db, reminder)).toEqual({ ok: false, reason: "CONFLICT" })
    logs.expectLogged("foundation.idempotency.conflict", {
      scope: "test.notify",
    })
  })

  test("a second one afterwards gets the first one's result", async () => {
    const db = await freshDatabase()
    const logs = captureLogs()
    await won(await claim(db, reminder)).finish({ sent: ["m-1", "m-2"] })
    expect(await claim(db, reminder)).toEqual({
      ok: true,
      replayed: true,
      result: { sent: ["m-1", "m-2"] },
    })
    logs.expectLogged("foundation.idempotency.replayed", {
      scope: "test.notify",
    })
  })

  test.each([
    ["while it is being done", false],
    ["afterwards", true],
  ])("the same key for something else is refused, %s", async (_, finished) => {
    const db = await freshDatabase()
    const logs = captureLogs()
    const first = won(await claim(db, reminder))
    if (finished) await first.finish({})
    const other = { ...reminder, payload: { batch: "b-1", drafts: 4 } }
    expect(await claim(db, other)).toEqual({
      ok: false,
      reason: "IDEMPOTENCY_KEY_REUSED",
    })
    logs.expectLogged("foundation.idempotency.key-reused", {
      scope: "test.notify",
    })
  })

  test("the order of the payload's fields doesn't matter, their depth and list order do", async () => {
    const db = await freshDatabase()
    const payload = { to: { id: 1, via: "push" }, drafts: ["a", "b"] }
    await won(await claim(db, { ...reminder, payload })).finish({})
    const reordered = {
      drafts: ["a", "b"],
      note: undefined,
      to: { via: "push", id: 1 },
    }
    expect(await claim(db, { ...reminder, payload: reordered })).toMatchObject({
      replayed: true,
    })
    for (const different of [
      { ...payload, drafts: ["b", "a"] },
      { ...payload, to: { id: 1, via: "email" } },
    ])
      expect(
        await claim(db, { ...reminder, payload: different })
      ).toMatchObject({ reason: "IDEMPOTENCY_KEY_REUSED" })
  })

  test("the payload's fingerprint is the same in every version of the app", async () => {
    // Another way to make it would refuse every retry that crosses a deploy.
    const db = await freshDatabase()
    await claim(db, { ...reminder, payload: { to: null, drafts: [3, "é"] } })
    const [row] = await db.select().from(idempotencyKeys)
    expect(row?.payloadHash).toBe(
      createHash("sha256").update('{"drafts":[3,"é"],"to":null}').digest("hex")
    )
  })

  test("the same key in another scope is another piece of work", async () => {
    const db = await freshDatabase()
    await claim(db, reminder)
    expect(await claim(db, { ...reminder, scope: "test.spend" })).toMatchObject(
      { ok: true, replayed: false }
    )
  })

  test("work that surely didn't happen can be given back", async () => {
    const db = await freshDatabase()
    await won(await claim(db, reminder)).release()
    expect(await claim(db, reminder)).toMatchObject({
      ok: true,
      replayed: false,
    })
  })

  test("a claim is settled once: done stays done", async () => {
    const db = await freshDatabase()
    const first = won(await claim(db, reminder))
    await first.finish({ sent: 1 })
    const again = "test.notify: this claim is already finished or released"
    await expect(first.finish({ sent: 2 })).rejects.toThrow(again)
    await expect(first.release()).rejects.toThrow(again)
    expect(await claim(db, reminder)).toMatchObject({ result: { sent: 1 } })
  })

  test("an attempt that gave its claim back can't settle the next one's", async () => {
    // A release whose answer got lost is tried again while the next attempt
    // is at work: that must not let a third one in.
    const db = await freshDatabase()
    const first = won(await claim(db, reminder))
    await first.release()
    const second = won(await claim(db, reminder))
    const gone = "test.notify: this claim is already finished or released"
    await expect(first.release()).rejects.toThrow(gone)
    await expect(first.finish({ sent: 1 })).rejects.toThrow(gone)
    expect(await claim(db, reminder)).toMatchObject({ reason: "CONFLICT" })
    await second.finish({ sent: 2 })
    expect(await claim(db, reminder)).toMatchObject({ result: { sent: 2 } })
  })

  test("settling one claim leaves the others alone", async () => {
    const db = await freshDatabase()
    const others = [
      { ...reminder, key: "another key" },
      { ...reminder, scope: "test.spend" },
    ]
    for (const other of others) await claim(db, other)
    await won(await claim(db, reminder)).finish({})
    await won(await claim(db, { ...reminder, key: "a third" })).release()
    for (const other of others)
      expect(await claim(db, other)).toMatchObject({ reason: "CONFLICT" })
  })

  test("inside a transaction that fails, nothing was claimed", async () => {
    const db = await freshDatabase()
    await expect(
      db.transaction(async (tx) => {
        await won(await claim(tx, reminder)).finish({})
        throw new Error("the work failed")
      })
    ).rejects.toThrow("the work failed")
    expect(await claim(db, reminder)).toMatchObject({ replayed: false })
  })

  test("given back in the moment between the two queries: try again later", async () => {
    const db = await freshDatabase()
    const first = won(await claim(db, reminder))
    // One connection: what is asked first is done first.
    let released: Promise<void> | undefined
    const between = new Proxy(db, {
      get(target, name: keyof typeof db) {
        if (name === "select") released = first.release()
        return target[name]
      },
    })
    expect(await claim(between, reminder)).toEqual({
      ok: false,
      reason: "CONFLICT",
    })
    await released
    expect(await db.select().from(idempotencyKeys)).toEqual([])
  })

  test("the logs never hold the key, the payload or the result", async () => {
    const db = await freshDatabase()
    const logs = captureLogs()
    await won(await claim(db, reminder)).finish({ message: "m-1" })
    await claim(db, reminder)
    await claim(db, { ...reminder, payload: { batch: "b-2" } })
    const text = JSON.stringify(logs.lines)
    expect(logs.lines).toHaveLength(2)
    for (const secret of ["draft-batch", "b-1", "b-2", "m-1"])
      expect(text).not.toContain(secret)
  })
})
