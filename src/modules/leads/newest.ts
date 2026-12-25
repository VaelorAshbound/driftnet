import { and, eq, lt, or } from "void/db"
import type { AnyPgColumn } from "void/schema-pg"
import type { PageStart } from "#/lib/page.ts"

/** In a list with the newest first: what comes after this item. */
export const isAfter = (
  row: { createdAt: AnyPgColumn; id: AnyPgColumn },
  start: PageStart | undefined
) =>
  start &&
  or(
    lt(row.createdAt, start.createdAt),
    and(eq(row.createdAt, start.createdAt), lt(row.id, start.id))
  )
