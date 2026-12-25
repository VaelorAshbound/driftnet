// How much may be spent (section `spend` of the settings). Read field by
// field: what can't be read is $0, never somebody's default (gotchas).
import { z } from "zod"
import { MAX_CAP_CENTS } from "#/lib/spend-cap.ts"
import type { AuthDatabase } from "../auth/adapter.ts"
import { log } from "../log.ts"
import { readRow, saveRow } from "../settings/rows.ts"

const Cents = z.int().min(0).max(MAX_CAP_CENTS)
const Fields = z.record(z.string(), z.unknown())

export type Caps = {
  monthCents: number
  /** Undefined: only the month's. */
  taskCents: number | undefined
  model: string
}

function centsOf(value: unknown, field: string): number {
  const { success, data } = Cents.safeParse(value)
  if (success) return data
  log.error("spend.cap.unreadable", { field })
  return 0
}

/** The month's, for the owner's screen. `version`: 0 while there is none. */
export async function readCap(db: AuthDatabase) {
  const row = await readRow(db, "spend")
  const { capCents = 0 } = Fields.safeParse(row?.value).data ?? {}
  return {
    capCents: centsOf(capCents, "capCents"),
    version: row?.version ?? 0,
  }
}

/** All the rest of the section stays as it is: a task's own cap that can't be
 *  read still stops that task. */
const Section = z.looseObject({ capCents: Cents.catch(0) })

export const saveCap = (
  db: AuthDatabase,
  { capCents, expectedVersion }: { capCents: number; expectedVersion: number }
) =>
  saveRow(db, {
    section: "spend",
    schema: Section,
    patch: { capCents },
    expectedVersion,
  })

export async function readCaps(
  db: AuthDatabase,
  task: { id: string; model: string }
): Promise<Caps> {
  const row = await readRow(db, "spend")
  // Never set: nothing may be spent, and that is no mistake.
  if (!row) return { monthCents: 0, taskCents: undefined, model: task.model }
  const stored = Fields.safeParse(row.value).data ?? {}
  const { capCents, taskCapsCents = {}, models = {} } = stored
  const perTask = Fields.safeParse(taskCapsCents)
  const isTaskCapped = !perTask.success || Object.hasOwn(perTask.data, task.id)
  const named = Fields.safeParse(models).data?.[task.id]
  return {
    monthCents: centsOf(capCents, "capCents"),
    taskCents: isTaskCapped
      ? centsOf(perTask.data?.[task.id], "taskCapsCents")
      : undefined,
    model: z.string().min(1).safeParse(named).data ?? task.model,
  }
}
