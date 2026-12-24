import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { describe, expect, onTestFinished, test } from "vite-plus/test"
import { emptyPostgres } from "#test/support/database.ts"
import {
  applyMigrations,
  readMigrations,
  type Migration,
  type SqlClient,
} from "./migrations.ts"

const applied = "select name from _void_migrations order by name"
const things = { name: "20260101000000_things.sql", sql: "create table a ()" }
const more = { name: "20260102000000_more.sql", sql: "create table b ()" }

describe("applyMigrations", () => {
  test("runs each file once, in order, and says which", async () => {
    const client = await emptyPostgres()
    expect(await applyMigrations(client, [things])).toEqual([things.name])
    expect(await applyMigrations(client, [things, more])).toEqual([more.name])
    expect(await applyMigrations(client, [things, more])).toEqual([])
    const { rows } = await client.query(applied)
    expect(rows).toEqual([{ name: things.name }, { name: more.name }])
  })

  test("a file that fails leaves nothing behind, and nothing after it runs", async () => {
    const client = await emptyPostgres()
    const broken = { ...more, sql: "create table b (); create table a ()" }
    const last = { name: "20260103000000_last.sql", sql: "create table c ()" }
    await expect(
      applyMigrations(client, [things, broken, last])
    ).rejects.toThrow(
      `${more.name} failed, nothing of it stays: relation "a" already exists`
    )
    const tables = await client.query(
      "select relname from pg_class where relname in ('a', 'b', 'c')"
    )
    expect(tables.rows).toEqual([{ relname: "a" }])
    expect((await client.query(applied)).rows).toEqual([{ name: things.name }])
    // The transaction is over: the fixed file runs on the same connection.
    expect(await applyMigrations(client, [things, more])).toEqual([more.name])
  })

  test("a commit that gives no answer may have worked, and says so", async () => {
    const client = await emptyPostgres()
    const cutOff: SqlClient = {
      async query(text, values) {
        const answer = await client.query(text, values)
        if (text === "commit") throw new Error("connection lost")
        return answer
      },
    }
    await expect(applyMigrations(cutOff, [things])).rejects.toThrow(
      `${things.name} may have run, though its commit failed (run this again to see): connection lost`
    )
    expect(await applyMigrations(client, [things])).toEqual([])
  })

  test("refuses a database that newer code has changed", async () => {
    const client = await emptyPostgres()
    await applyMigrations(client, [things, more])
    const last = { name: "20260103000000_last.sql", sql: "create table c ()" }
    await expect(applyMigrations(client, [things, last])).rejects.toThrow(
      `this database has had ${more.name}, which isn't in db/migrations here`
    )
    expect((await client.query(applied)).rows).toHaveLength(2)
  })

  test("waits at most 5 seconds for a table in use", async () => {
    const client = await emptyPostgres()
    const sql = "create table l as select current_setting('lock_timeout') as t"
    await applyMigrations(client, [{ ...things, sql }])
    expect((await client.query("select t from l")).rows).toEqual([{ t: "5s" }])
    // For that file only.
    expect((await client.query("show lock_timeout")).rows).toEqual([
      { lock_timeout: "0" },
    ])
  })
})

describe("readMigrations", () => {
  function folder(files: Record<string, string>) {
    const dir = mkdtempSync(join(tmpdir(), "migrations-"))
    onTestFinished(() => rmSync(dir, { recursive: true }))
    mkdirSync(join(dir, "meta"))
    for (const [name, text] of Object.entries(files))
      writeFileSync(join(dir, name), text)
    return dir
  }
  const journal = (...tags: string[]) =>
    JSON.stringify({ entries: tags.map((tag) => ({ tag })) })

  test("gives the files oldest first", () => {
    const dir = folder({
      "20260102000000_more.sql": more.sql,
      "20260101000000_things.sql": things.sql,
      "meta/_journal.json": journal(
        "20260101000000_things",
        "20260102000000_more"
      ),
    })
    expect(readMigrations(dir)).toEqual([things, more])
  })

  test.each([
    ["a file the journal doesn't know", journal()],
    ["another order", journal("20260102000000_more", "20260101000000_things")],
  ])("refuses %s", (_, text) => {
    const dir = folder({
      "20260101000000_things.sql": things.sql,
      "20260102000000_more.sql": more.sql,
      "meta/_journal.json": text,
    })
    expect(() => readMigrations(dir)).toThrow(
      "db/migrations and its meta/_journal.json don't list the same files"
    )
  })
})

describe("our own migrations", () => {
  test("build the whole database from nothing", async () => {
    const client = await emptyPostgres()
    const all = readMigrations()
    expect(all.length).toBeGreaterThan(0)
    expect(await applyMigrations(client, all)).toEqual(all.map((m) => m.name))
  })

  test("let the app run a function only when it is given the right", async () => {
    const client = await emptyPostgres()
    await applyMigrations(client, readMigrations())
    await client.query(
      "grant usage on schema public to app; create function f() returns int return 1"
    )
    const asApp = "set role app; select f() as one"
    await expect(client.query(asApp)).rejects.toThrow(
      "permission denied for function f"
    )
    await client.query("reset role; grant execute on function f() to app")
    expect((await client.query(asApp)).rows).toEqual([{ one: 1 }])
    await client.query("reset role")
  })

  test("are ones Void's deploy accepts", async () => {
    // It refuses a DROP, a rename or an UPDATE of every row in a file without
    // the line `-- void:allow-destructive`, but only after ours have run on
    // production. So its own check runs here too.
    const dist = resolve("node_modules/void/dist")
    const chunks = readdirSync(dist).filter((f) => /^validate-.*mjs$/.test(f))
    const loaded = (await Promise.all(
      chunks.map((file) => import(join(dist, file)))
    )) as { validateMigrations?: (all: Migration[]) => unknown }[]
    const validate = loaded.find(
      (m) => m.validateMigrations
    )?.validateMigrations
    if (!validate) throw new Error("Void's check has moved: find it again")
    expect(() => validate([{ ...things, sql: "drop table a" }])).toThrow(
      "void:allow-destructive"
    )
    expect(() => validate(readMigrations())).not.toThrow()
  })
})
