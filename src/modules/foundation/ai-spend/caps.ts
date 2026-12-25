// How much may be spent (section `spend` of the settings). Read field by
// field: what can't be read is $0, never somebody's default (gotchas).
import { z } from "zod"
import type { AuthDatabase } from "../auth/adapter.ts"
import { log } from "../log.ts"
import { readRow } from "../settings/rows.ts"

/** $1,000: more is a slip of the finger. */
export const MAX_CAP_CENTS = 100_000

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
