import { sql } from "void/db"
import type { AnyPgColumn } from "void/schema-pg"
import type { PageStart } from "#/lib/page.ts"

/** In a list with the newest first: what comes after this item. As a pair, so
 *  that an index starts there and doesn't read what is before. */
export const isAfter = (
  row: { createdAt: AnyPgColumn; id: AnyPgColumn },
  start: PageStart | undefined
) =>
  start &&
  sql`(${row.createdAt}, ${row.id}) < (${sql.param(start.createdAt, row.createdAt)}, ${start.id}::uuid)`
