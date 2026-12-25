// What the owner wants to hear about, and when not to.
import { quietUntil } from "#/lib/quiet-hours.ts"
import type { AuthDatabase } from "../auth/adapter.ts"
import { type NotificationKind, NotificationPreferences } from "../contract.ts"
import { readRow, saveRow, valueOf } from "../settings/rows.ts"
import { readSettings } from "../settings/settings.ts"

const SECTION = "notifications"

/** Nothing is muted until the owner says so. */
export async function readPreferences(
  db: AuthDatabase
): Promise<{ mutedKinds: NotificationKind[]; version: number }> {
  const row = await readRow(db, SECTION)
  const value = row && valueOf(SECTION, NotificationPreferences, row.value)
  return {
    mutedKinds: value?.mutedKinds ?? [],
    version: row?.version ?? 0,
  }
}

export const savePreferences = (
  db: AuthDatabase,
  {
    mutedKinds,
    expectedVersion,
  }: { mutedKinds: NotificationKind[]; expectedVersion: number }
) =>
  saveRow(db, {
    section: SECTION,
    schema: NotificationPreferences,
    patch: { mutedKinds },
    expectedVersion,
  })

/** The quiet hours, and when those that it is in now end. */
export async function quietHoursNow(db: AuthDatabase) {
  const schedule = await readSettings(db, "schedule")
  if (!schedule.ok) return { quietHours: null, quietUntil: null }
  const { quietHours, timeZone } = schedule.value
  return {
    quietHours: { ...quietHours, timeZone },
    quietUntil: quietUntil(quietHours, timeZone, new Date()) ?? null,
  }
}

/** None are set: none are quiet. */
export const quietNow = async (db: AuthDatabase) =>
  (await quietHoursNow(db)).quietUntil ?? undefined
