// One row per section, legal name included (SPEC-foundation C2). A save says
// which version it was made from, so that two devices can't undo each
// other's work unseen.
import { and, eq, sql } from "void/db"
import type { z } from "zod"
import { sharedError } from "../api/errors.ts"
import type { AuthDatabase } from "../auth/adapter.ts"
import { timedQuery } from "../db.ts"
import { log } from "../log.ts"
import { settings } from "../schema.ts"

type Section = typeof settings.$inferSelect.section

/** All of them; of the legal name only that there is one. */
export const readRows = (db: AuthDatabase) =>
  timedQuery("foundation.settings.read", () =>
    db
      .select({
        section: settings.section,
        value: sql<unknown>`case when ${settings.section} <> 'legal' then ${settings.value} end`,
        version: settings.version,
      })
      .from(settings)
  )

export async function readRow(db: AuthDatabase, section: Section) {
  const [row] = await timedQuery("foundation.settings.read-one", () =>
    db
      .select({ value: settings.value, version: settings.version })
      .from(settings)
      .where(eq(settings.section, section))
  )
  return row
}

/** What is stored, if it still is what this app calls a `schema`. */
export function valueOf<T extends z.ZodType>(
  section: Section,
  schema: T,
  value: unknown
): z.output<T> | undefined {
  const parsed = schema.safeParse(value)
  if (parsed.success) return parsed.data
  // Which section: what is in it never gets into a log.
  log.error("foundation.settings.invalid", { section })
  return undefined
}

/** `patch`: what isn't in it stays as it was. */
export async function saveRow<T extends z.ZodObject>(
  db: AuthDatabase,
  {
    section,
    schema,
    patch,
    expectedVersion,
  }: {
    section: Section
    schema: T
    patch: Partial<z.input<T>>
    expectedVersion: number
  }
): Promise<{ version: number }> {
  const conflict = () => {
    log.info("foundation.settings.conflict", {
      section,
      version: expectedVersion,
    })
    return sharedError("CONFLICT")
  }
  const row = await readRow(db, section)
  if ((row?.version ?? 0) !== expectedVersion) throw conflict()
  const before = row && valueOf(section, schema, row.value)
  const next = schema.safeParse({ ...before, ...patch })
  if (!next.success)
    throw sharedError("VALIDATION_FAILED", {
      data: { issues: next.error.issues },
    })
  const value = next.data
  // Another save may have come in between: then none of these finds its row.
  const [saved] = await timedQuery("foundation.settings.save", () =>
    row
      ? db
          .update(settings)
          .set({
            value,
            version: sql`${settings.version} + 1`,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(settings.section, section),
              eq(settings.version, expectedVersion)
            )
          )
          .returning({ version: settings.version })
      : db
          .insert(settings)
          .values({ section, value })
          .onConflictDoNothing()
          .returning({ version: settings.version })
  )
  if (!saved) throw conflict()
  log.info("foundation.settings.updated", { section, version: saved.version })
  return saved
}
