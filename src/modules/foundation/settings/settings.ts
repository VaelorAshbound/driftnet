// The owner's settings (SPEC-foundation C2), all but the legal name
// (legal.ts).
import type { z } from "zod"
import type { AuthDatabase } from "../auth/adapter.ts"
import {
  type SectionName,
  type SectionValue,
  type Settings,
  SettingsSections,
  type SettingsChange,
} from "../contract.ts"
import { readRow, readRows, saveRow, valueOf } from "./rows.ts"

/** For other modules: a section that is missing or unusable says so, and is
 *  never replaced by a default. */
export async function readSettings<S extends SectionName>(
  db: AuthDatabase,
  section: S
): Promise<
  | { ok: true; value: SectionValue<S>; version: number }
  | { ok: false; reason: "NOT_SET" | "INVALID" }
> {
  const row = await readRow(db, section)
  if (!row) return { ok: false, reason: "NOT_SET" }
  const value = valueOf(section, SettingsSections[section], row.value)
  return value
    ? { ok: true, value: value as SectionValue<S>, version: row.version }
    : { ok: false, reason: "INVALID" }
}

/** For the owner's screen. */
export async function readAllSettings(db: AuthDatabase): Promise<Settings> {
  const rows = await readRows(db)
  const stored = <S extends SectionName>(section: S) => {
    const row = rows.find((one) => one.section === section)
    const value = row && valueOf(section, SettingsSections[section], row.value)
    return {
      value: (value ?? null) as SectionValue<S> | null,
      version: row?.version ?? 0,
    }
  }
  return {
    identity: stored("identity"),
    company: stored("company"),
    offers: stored("offers"),
    goals: stored("goals"),
    schedule: stored("schedule"),
    isLegalNameSet: rows.some(({ section }) => section === "legal"),
  }
}

export const saveSettings = (
  db: AuthDatabase,
  { section, patch, expectedVersion }: z.output<typeof SettingsChange>
) =>
  saveRow(db, {
    section,
    schema: SettingsSections[section] as z.ZodObject,
    patch,
    expectedVersion,
  })
