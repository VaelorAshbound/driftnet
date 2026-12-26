import type { PgliteDatabase } from "drizzle-orm/pglite"
import { sql } from "drizzle-orm"
import { expect, test } from "vite-plus/test"
import { freshDatabase } from "../../../../test/support/database.ts"

// Deleting a lead deletes everything about it, in every module there will be:
// this reads the database's own catalogue (SPEC-leads, "For later modules").

/** Columns with a lead's id under another name. */
const OTHER_NAMES = [
  "came_with_id",
  "into_id",
  "merged_into_id",
  "other_came_with_id",
  "other_id",
]
/** It names the lead an event was written for, and goes with `lead_id`. */
const NONE_ON_PURPOSE = ["lead_events.called_with_id"]

const withoutCascade = async (db: PgliteDatabase) => {
  const names = sql.join(
    OTHER_NAMES.map((name) => sql`${name}`),
    sql`, `
  )
  const { rows } = await db.execute<{ name: string; cascades: boolean }>(sql`
    select t.relname || '.' || a.attname as name, exists (
      select 1 from pg_constraint c
      where c.contype = 'f' and c.conrelid = t.oid and c.conkey = array[a.attnum]
        and c.confrelid = 'leads'::regclass and c.confdeltype = 'c'
    ) as cascades
    from pg_attribute a join pg_class t on t.oid = a.attrelid
    where t.relkind in ('r', 'p') and t.relnamespace = 'public'::regnamespace
      and not a.attisdropped
      and (a.attname ~ 'lead_id$' or a.attname in (${names})
        or a.attname = 'called_with_id')
    order by 1`)
  expect(rows.length).toBeGreaterThan(12)
  return rows.filter(({ cascades }) => !cascades).map(({ name }) => name)
}

test("every column with a lead's id goes with the lead", async () => {
  const db = await freshDatabase()
  expect(await withoutCascade(db)).toEqual(NONE_ON_PURPOSE)
})

test.each([
  ["no foreign key", "uuid"],
  ["one that stops the deletion", "uuid references leads (id)"],
  ["one that only forgets it", "uuid references leads (id) on delete set null"],
])("a planted one is found: %s", async (_, type) => {
  const db = await freshDatabase()
  await db.execute(
    `create table audit_reports (id uuid, first_lead_id ${type})`
  )
  expect(await withoutCascade(db)).toEqual([
    "audit_reports.first_lead_id",
    ...NONE_ON_PURPOSE,
  ])
})
