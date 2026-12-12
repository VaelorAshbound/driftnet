### 2026-12-12T12:45:58Z
Created.

### 2026-12-12T13:29:35Z
From DN-29: wire the Neon branch cap into CI (CONSTRAINTS.md 'Switched on in DN-5'): GitHub secrets NEON_API_KEY and NEON_PROJECT_IDS (app project and the CI project), run 'node scripts/neon-branches.ts' in check:full and '--room 1' before any CI step creates a branch; delete PR branches on PR close. Move the row into 'Enforced numbers' in the same PR.

### 2026-12-12T14:27:17Z
From DN-20: feed the real Drizzle tables into the personal-data inventory test (src/modules/foundation/personal-data.test.ts, last test): getTableConfig over every src/modules/*/schema.ts table -> { table, columns }, then checkInventory(tables, PERSONAL_DATA) must be []. Add each new table's personal columns to PERSONAL_DATA in the same task.
