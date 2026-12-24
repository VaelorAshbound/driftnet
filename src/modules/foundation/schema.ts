// The foundation module's tables. db/schema/index.ts exports them to Void
// and drizzle-kit; every change here needs a migration (AGENTS.md,
// "Database code").
import { sql } from "void/db"
import {
  check,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from "void/schema-pg"

/** Work that must happen once: each row is one intent (SPEC-foundation C0,
 *  "Idempotency"). Keys and results hold ids, never personal data. */
export const idempotencyKeys = pgTable(
  "idempotency_keys",
  {
    scope: text("scope").notNull(),
    key: text("key").notNull(),
    /** Which attempt holds it: no other may settle it. */
    claimId: uuid("claim_id").notNull(),
    payloadHash: text("payload_hash").notNull(),
    state: text("state", { enum: ["in-flight", "done"] })
      .notNull()
      .default("in-flight"),
    result: jsonb("result"),
    createdAt: timestamp("created_at", { withTimezone: true, precision: 3 })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.scope, table.key] }),
    check(
      "idempotency_keys_state",
      sql`${table.state} in ('in-flight', 'done')`
    ),
  ]
)
