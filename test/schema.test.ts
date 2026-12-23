import { is, sql } from "drizzle-orm"
import { getTableConfig, PgTable } from "drizzle-orm/pg-core"
import { describe, expect, test } from "vite-plus/test"
import * as schema from "../db/schema/index.ts"
import { freshDatabase } from "./support/database.ts"

// A table changed in the code without a migration, or the other way round,
// is found here, not by the first query in production.
const tables = Object.values(schema)
  .filter((value) => is(value, PgTable))
  .map((table) => getTableConfig(table))

describe("the migrations build the tables the code describes", () => {
  test("all of them, and no others", async () => {
    const db = await freshDatabase()
    const { rows } = await db.execute(
      sql`select tablename as name from pg_tables where schemaname = 'public'`
    )
    const described = ["_void_migrations", ...tables.map(({ name }) => name)]
    expect(new Set(rows)).toEqual(new Set(described.map((name) => ({ name }))))
  })

  test.each(tables)("$name", async (table) => {
    const db = await freshDatabase()
    const columns = await db.execute(sql`
      select column_name as name, is_nullable = 'NO' as required
      from information_schema.columns where table_name = ${table.name}
      order by ordinal_position`)
    expect(columns.rows).toEqual(
      table.columns.map(({ name, notNull }) => ({ name, required: notNull }))
    )
    const rules = await db.execute(sql`
      select conname as name from pg_constraint
      where conrelid = ${table.name}::regclass and contype in ('p', 'c')`)
    const described = [
      ...table.primaryKeys.map((key) => key.getName()),
      ...table.checks.map((check) => check.name),
    ]
    expect(new Set(rules.rows)).toEqual(
      new Set(described.map((name) => ({ name })))
    )
  })
})
