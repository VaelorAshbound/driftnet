// The owner's legal name (SPEC-foundation C2): for proposals, contracts and
// invoices only, so only `pipeline` may import this file
// (.dependency-cruiser.cjs, "legal-name-is-for-pipeline"). Never export it
// from index.ts.
import type { AuthDatabase } from "./auth/adapter.ts"
import { LegalIdentity } from "./contract.ts"
import { readRow, saveRow, valueOf } from "./settings/rows.ts"

export async function readLegalIdentity(
  db: AuthDatabase
): Promise<
  { ok: true; value: LegalIdentity } | { ok: false; reason: "NOT_SET" }
> {
  const row = await readRow(db, "legal")
  const value = row && valueOf("legal", LegalIdentity, row.value)
  return value ? { ok: true, value } : { ok: false, reason: "NOT_SET" }
}

/** For the field where the owner types it. */
export async function readLegalName(db: AuthDatabase) {
  const row = await readRow(db, "legal")
  const value = row && valueOf("legal", LegalIdentity, row.value)
  return { legalName: value?.legalName ?? null, version: row?.version ?? 0 }
}

export const saveLegalName = (
  db: AuthDatabase,
  { expectedVersion, ...patch }: LegalIdentity & { expectedVersion: number }
) =>
  saveRow(db, {
    section: "legal",
    schema: LegalIdentity,
    patch,
    expectedVersion,
  })
