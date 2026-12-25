// Lists come in pages (SPEC-foundation C0): newest first, each page starting
// after the last item of the one before, by (createdAt, id). Tables that are
// paged keep createdAt as `timestamptz(3)`: a Date holds milliseconds, and a
// column with microseconds would lose rows between two pages.
import { z } from "zod"
import { isId, type Id } from "./ids.ts"

export type Page<T> = { items: T[]; nextCursor: string | null }

/** Where a page starts: after this item. Its id fits any table's column. */
export type PageStart = { createdAt: Date; id: Id<never> }

type Listed = { createdAt: Date; id: string }

// 14 digits end in the year 5138: Postgres refuses years of five digits.
const START = /^(\d{1,14})\.(.+)$/

export function toCursor({ createdAt, id }: Listed): string {
  return btoa(`${createdAt.getTime()}.${id}`)
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "")
}

/** Undefined for anything toCursor didn't write. A cursor isn't a secret and
 *  isn't signed: a well-formed one can only start a list somewhere else. */
function fromCursor(cursor: string): PageStart | undefined {
  let text: string
  try {
    text = atob(cursor.replaceAll("-", "+").replaceAll("_", "/"))
  } catch {
    return undefined
  }
  const [, ms, id] = START.exec(text) ?? []
  if (!isId(id)) return undefined
  const start = { createdAt: new Date(Number(ms)), id }
  return toCursor(start) === cursor ? start : undefined
}

/** What every list takes. The handler gets `cursor` as a PageStart. */
export const PageInput = z.object({
  cursor: z
    .string()
    .max(100)
    .transform((cursor, ctx) => {
      const start = fromCursor(cursor)
      if (start) return start
      ctx.addIssue({ code: "custom", message: "This page doesn't exist." })
      return z.NEVER
    })
    .optional(),
  limit: z.int().min(1).max(100).default(25),
})

/** The same, in the handler. */
export type PageAsked = z.output<typeof PageInput>

/** What every list answers, for a contract's `.output()`. */
export const pageSchema = <T extends z.ZodType>(item: T) =>
  z.object({ items: z.array(item), nextCursor: z.string().nullable() })

/** Query `limit + 1` rows: the extra one says that there is a next page. */
export function toPage<T extends Listed>(
  rows: readonly T[],
  limit: number
): Page<T> {
  const items = rows.slice(0, limit)
  const last = items.at(-1)
  const nextCursor = last && rows.length > limit ? toCursor(last) : null
  return { items, nextCursor }
}
