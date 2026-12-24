import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { generateDrizzleJson, generateMigration } from "drizzle-kit/api"
import { expect, test } from "vite-plus/test"
import * as schema from "../db/schema/index.ts"
import {
  applyMigrations,
  readMigrations,
  type SqlClient,
} from "../scripts/lib/migrations.ts"
import { emptyPostgres } from "./support/database.ts"

// A table changed in the code without a migration, or the other way round,
// is found here, not by the first query in production.
const described = generateDrizzleJson(schema)

/** Every column, rule and index, in Postgres's own words. NOT NULL is with
 *  its column: as a rule (type n) it keeps the name of a renamed one. */
async function everything(client: SqlClient) {
  const { rows } = await client.query(`
    with ours as (select oid, relname from pg_class
      where relnamespace = 'public'::regnamespace and relkind = 'r'
        and relname <> '_void_migrations')
    select relname as "table", attname as name, concat_ws(' ',
        format_type(atttypid, atttypmod),
        case when attnotnull then 'not null' end,
        'default ' || pg_get_expr(adbin, adrelid)) as is
      from ours join pg_attribute on attrelid = ours.oid and attnum > 0
        and not attisdropped
      left join pg_attrdef on adrelid = ours.oid and adnum = attnum
    union all select relname, conname, pg_get_constraintdef(pg_constraint.oid)
      from ours join pg_constraint on conrelid = ours.oid and contype <> 'n'
    union all select tablename, indexname, indexdef
      from ours join pg_indexes on tablename = relname
    order by 1, 2, 3`)
  return rows
}

test("the migrations build exactly the tables the code describes", async () => {
  const { client } = await emptyPostgres()
  await applyMigrations(client, readMigrations())
  const migrated = await everything(client)

  // And once more from nothing, straight from the code. A rule written by
  // hand in a migration (a key between two modules' tables) goes in here by
  // hand too.
  await client.query("drop schema public cascade; create schema public")
  const nothing = generateDrizzleJson({})
  for (const statement of await generateMigration(nothing, described))
    await client.query(statement)

  expect(migrated).toContainEqual({
    table: "idempotency_keys",
    name: "created_at",
    is: "timestamp(3) with time zone not null default now()",
  })
  expect(migrated).toEqual(await everything(client))
})

test("void db generate would find nothing left to write", async () => {
  const meta = join("db", "migrations", "meta")
  const [latest = ""] = readdirSync(meta)
    .filter((file) => file.endsWith("_snapshot.json"))
    .toSorted()
    .slice(-1)
  const snapshot = JSON.parse(readFileSync(join(meta, latest), "utf8"))
  expect(await generateMigration(snapshot, described)).toEqual([])
})
