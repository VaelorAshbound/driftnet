import type { PgliteDatabase } from "drizzle-orm/pglite"
import { expect, test } from "vite-plus/test"
import {
  actAsApp,
  asTableOwner,
  emptyPostgres,
  freshDatabase,
} from "./support/database.ts"

// What every test with a database counts on: nothing is left of the test
// before it, however quickly its database was made (DN-90).

const one = async (db: PgliteDatabase, value: string) =>
  (await db.execute<{ value: unknown }>(`select ${value} as value`)).rows[0]
    ?.value

const USER =
  "insert into users (name, email) values ('Jordan Sample', 'owner@example.com')"
const USERS = "(select count(*)::int from users)"
/** A table keeps its number until it is made anew. */
const NUMBER = "'users'::regclass::oid::int"

test("rows are gone, and the tables are the same ones", async () => {
  const before = await freshDatabase()
  const number = await one(before, NUMBER)
  await before.execute(USER)
  await before.execute(
    "insert into sessions (user_id, token, method, expires_at) select id, 'made up', 'password', now() from users"
  )
  expect(await one(before, USERS)).toBe(1)
  const after = await freshDatabase()
  expect(await one(after, USERS)).toBe(0)
  expect(await one(after, "(select count(*)::int from sessions)")).toBe(0)
  expect(await one(after, NUMBER)).toBe(number)
})

test("rows that a trigger won't let go are gone too", async () => {
  const before = await freshDatabase()
  await before.execute(`create function keep() returns trigger
    language plpgsql as $$ begin return null; end $$`)
  await before.execute(`create trigger keep before delete on users
    for each row execute function keep()`)
  await before.execute(USER)
  const after = await freshDatabase()
  expect(await one(after, USERS)).toBe(0)
  await after.execute(USER)
  await after.execute("delete from users")
  expect(await one(after, USERS)).toBe(0)
})

test.each([
  [
    "a column",
    "alter table users add extra int",
    "(select count(*)::int from pg_attribute where attname = 'extra')",
    0,
  ],
  ["a table", "create table extra ()", "to_regclass('extra')", null],
  ["a dropped table", "drop table users cascade", USERS, 0],
  [
    "a function",
    "create function extra() returns int language sql as 'select 1'",
    "to_regproc('extra')",
    null,
  ],
  [
    "a right that was given",
    "grant delete on users to app",
    "has_table_privilege('app', 'users', 'delete')",
    false,
  ],
  [
    "a right that was taken",
    "revoke select on users from app",
    "has_table_privilege('app', 'users', 'select')",
    true,
  ],
])("%s is as before", async (_what, change, value, expected) => {
  const before = await freshDatabase()
  expect(await one(before, value)).toBe(expected)
  await before.execute(change)
  expect(await one(await freshDatabase(), value)).toBe(expected)
})

test("a change of the table owner's is undone, and the app isn't the owner", async () => {
  const before = await freshDatabase()
  await actAsApp()
  await asTableOwner(() => before.execute("create table extra ()"))
  expect(await one(before, "current_user::text")).toBe("app")
  const after = await freshDatabase()
  expect(await one(after, "current_user::text")).toBe("postgres")
  expect(await one(after, "to_regclass('extra')")).toBeNull()
})

test("an empty Postgres has none of our tables, and the next one all", async () => {
  await freshDatabase()
  const empty = await emptyPostgres()
  const { rows } = await empty.query(
    "select tablename from pg_tables where schemaname = 'public'"
  )
  expect(rows).toStrictEqual([])
  expect(await one(await freshDatabase(), USERS)).toBe(0)
})

// They would be gone from a test file's second database. One that has to
// leave rows: freshDatabase() then keeps them, as it does _void_migrations.
test("the migrations leave no rows, and no sequence", async () => {
  const before = await freshDatabase()
  await before.execute("create table extra ()")
  const db = await freshDatabase()
  const { rows } = await db.execute<{ name: string }>(
    `select relname as name from pg_class
     where relnamespace = 'public'::regnamespace and relkind = 'r'`
  )
  expect(rows.length).toBeGreaterThan(20)
  const full: string[] = []
  for (const { name } of rows)
    if (await one(db, `exists (select from "${name}")`)) full.push(name)
  expect(full).toStrictEqual(["_void_migrations"])
  // Nor a sequence, which would go on counting where the last test stopped.
  expect(
    await one(db, "(select count(*)::int from pg_class where relkind = 'S')")
  ).toBe(0)
})
