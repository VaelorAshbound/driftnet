import type { PgliteDatabase } from "drizzle-orm/pglite"
import { sql } from "drizzle-orm"
import { beforeEach, describe, expect, test } from "vite-plus/test"
import { freshDatabase } from "../../../../test/support/database.ts"
import type { LeadKey } from "../identity/keys.ts"
import type { Source } from "../record/sighting.ts"
import { leadTombstones } from "../schema.ts"
import { hashWith } from "./hash.ts"
import {
  addTombstones,
  hashesOf,
  itemMark,
  lockHashes,
  readTombstones,
  removeTombstones,
} from "./tombstones.ts"

const hashOf = hashWith(() => "made up")
const [one, two, three] = ["1", "2", "3"].map((value) =>
  hashOf({ type: "domain", value })
) as [string, string, string]
let db: PgliteDatabase
beforeEach(async () => {
  db = await freshDatabase()
})

describe("a tombstone", () => {
  test("is there once for each reason, and with its day", async () => {
    await addTombstones(db, [one, two], "deleted")
    await addTombstones(db, [one], "deleted")
    await addTombstones(db, [one], "on-request")
    await addTombstones(db, [], "deleted")
    const found = await readTombstones(db, [one, three])
    expect(found.map(({ reason }) => reason).toSorted()).toEqual([
      "deleted",
      "on-request",
    ])
    expect(await readTombstones(db, [])).toEqual([])
    const [row] = await db.select().from(leadTombstones)
    expect(row?.day).toMatch(/^\d{4}-\d\d-\d\d$/)
  })

  test("goes when the owner takes it back, but not on request", async () => {
    await addTombstones(db, [one, three], "dismissed")
    await addTombstones(db, [one, two], "on-request")
    await removeTombstones(db, [])
    expect(await db.$count(leadTombstones)).toBe(4)
    await removeTombstones(db, [one, two])
    expect(await readTombstones(db, [one, two, three])).toEqual(
      expect.arrayContaining([
        { hash: one, reason: "on-request" },
        { hash: two, reason: "on-request" },
        { hash: three, reason: "dismissed" },
      ])
    )
    expect(await db.$count(leadTombstones)).toBe(3)
  })
})

test("what a sighting could be known by: never its name", () => {
  const key = (type: LeadKey["type"], isIdentity: boolean): LeadKey => ({
    type,
    value: "x",
    isIdentity,
  })
  const source: Source = { id: "sources-places.map", name: "The map" }
  const { sure, all } = hashesOf(hashOf, source, { itemId: "7" }, [
    key("domain", true),
    key("email", false),
    key("name", false),
  ])
  const item = hashOf(itemMark("sources-places.map", "7"))
  const site = hashOf({ type: "domain", value: "x" })
  expect(sure).toEqual([item, site])
  expect(all).toEqual([item, site, hashOf({ type: "email", value: "x" })])
})

test("nor a mail service, whatever was remembered before it was on our list", () => {
  const source: Source = { id: "sources-places.map", name: "The map" }
  const gmail: LeadKey = {
    type: "domain",
    value: "gmail.com",
    isIdentity: false,
  }
  // An address that only begins like one is somebody's.
  const own: LeadKey = {
    type: "email",
    value: "yahoo.sam@larkhaven.example",
    isIdentity: false,
  }
  const { all } = hashesOf(hashOf, source, { itemId: "7" }, [gmail, own])
  expect(all).toEqual([
    hashOf(itemMark("sources-places.map", "7")),
    hashOf(own),
  ])
})

test.each([
  [{ toDelete: true }, "ExclusiveLock"],
  [{}, "ShareLock"],
])("the lock is held until the end: %j", async (options, mode) => {
  const locks = sql`select mode, count(*)::int as many from pg_locks where locktype = 'advisory' group by mode`
  await db.transaction(async (tx) => {
    await lockHashes(tx, [], options)
    expect((await tx.execute(locks)).rows).toEqual([])
    await lockHashes(tx, [two, one, two, three], options)
    expect((await tx.execute(locks)).rows).toEqual([{ mode, many: 3 }])
  })
  expect((await db.execute(locks)).rows).toEqual([])
})
