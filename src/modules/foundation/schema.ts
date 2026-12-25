// The foundation module's tables. db/schema/index.ts exports them to Void
// and drizzle-kit; every change here needs a migration (AGENTS.md,
// "Database code").
import { sql } from "void/db"
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "void/schema-pg"

const time = (name: string) =>
  timestamp(name, { withTimezone: true, precision: 3 })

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
    createdAt: time("created_at").notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.scope, table.key] }),
    check(
      "idempotency_keys_state",
      sql`${table.state} in ('in-flight', 'done')`
    ),
  ]
)

/** Each time a job was asked for (SPEC-foundation C3, ADR 0011). This row is
 *  the truth; a message in the queue only says that there is something to do. */
export const jobRuns = pgTable(
  "job_runs",
  {
    id: uuid("id")
      .primaryKey()
      .default(sql`uuidv7()`),
    jobId: text("job_id").notNull(),
    idempotencyKey: text("idempotency_key").notNull(),
    payloadHash: text("payload_hash").notNull(),
    /** Ids, never personal data. Gone once the job is done. */
    payload: jsonb("payload"),
    status: text("status", {
      enum: ["queued", "running", "done", "skipped", "failed"],
    })
      .notNull()
      .default("queued"),
    /** How often it was started. */
    attempt: integer("attempt").notNull().default(0),
    /** Not before this. */
    dueAt: time("due_at").notNull().defaultNow(),
    /** By the attempt that is at it: only that one may end it. */
    startedAt: time("started_at"),
    endedAt: time("ended_at"),
    summary: text("summary"),
    errorCode: text("error_code"),
    errorText: text("error_text"),
    /** The owner has seen that it failed. */
    dismissedAt: time("dismissed_at"),
    createdAt: time("created_at").notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex("job_runs_job_key").on(table.jobId, table.idempotencyKey),
    index("job_runs_newest").on(table.createdAt.desc(), table.id.desc()),
    check(
      "job_runs_status",
      sql`${table.status} in ('queued', 'running', 'done', 'skipped', 'failed')`
    ),
  ]
)

/** A browser that gets notifications (SPEC-foundation C5). Whoever has all
 *  three can't send to it without our key as well. */
export const pushSubscriptions = pgTable("push_subscriptions", {
  id: uuid("id")
    .primaryKey()
    .default(sql`uuidv7()`),
  endpoint: text("endpoint").notNull().unique(),
  p256dh: text("p256dh").notNull(),
  auth: text("auth").notNull(),
  /** "Chrome on Android". */
  deviceLabel: text("device_label").notNull(),
  createdAt: time("created_at").notNull().defaultNow(),
  /** Gets nothing since then; the nightly clean-up deletes it. */
  removedAt: time("removed_at"),
})

/** What came in quiet hours and waits for their end. */
export const heldNotifications = pgTable("held_notifications", {
  /** Asking twice holds it once. */
  dedupeKey: text("dedupe_key").primaryKey(),
  kind: text("kind").notNull(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  url: text("url").notNull(),
  createdAt: time("created_at").notNull().defaultNow(),
})

/** What the owner set, a row per section (SPEC-foundation C2). The legal name
 *  is one of them: legal.ts reads it, nothing else. */
export const settings = pgTable(
  "settings",
  {
    section: text("section", {
      enum: [
        "identity",
        "company",
        "offers",
        "goals",
        "schedule",
        "legal",
        "notifications",
        "spend",
      ],
    }).primaryKey(),
    value: jsonb("value").notNull(),
    /** One more with each save: a save from an older one is refused. */
    version: integer("version").notNull().default(1),
    updatedAt: time("updated_at").notNull().defaultNow(),
  },
  (table) => [
    check(
      "settings_section",
      sql`${table.section} in ('identity', 'company', 'offers', 'goals', 'schedule', 'legal', 'notifications', 'spend')`
    ),
  ]
)

const id = () =>
  uuid("id")
    .primaryKey()
    .default(sql`uuidv7()`)

/** What was spent, and what a call that is on its way may cost at most
 *  (SPEC-foundation C4, ADR 0012). A row per call or bill. */
export const spendEntries = pgTable(
  "spend_entries",
  {
    id: id(),
    service: text("service", {
      enum: ["openrouter", "browser-run", "email", "neon", "other"],
    }).notNull(),
    /** The AI task. Null for everything that isn't AI. */
    task: text("task"),
    /** From the intent: asked twice, it is paid once. */
    key: text("key").notNull(),
    /** `held`: on its way. `unknown`: nobody knows what it cost. Both count
     *  as the most it could be. */
    status: text("status", { enum: ["held", "unknown", "settled"] }).notNull(),
    /** Millionths of a dollar: most calls cost far less than a cent. */
    micros: bigint("micros", { mode: "number" }).notNull(),
    model: text("model"),
    inputTokens: integer("input_tokens"),
    outputTokens: integer("output_tokens"),
    /** What it was asked, as a one-way hash. */
    inputHash: text("input_hash"),
    /** For a retry, so that it isn't paid twice. Gone after a week. */
    answer: jsonb("answer"),
    note: text("note"),
    createdAt: time("created_at").notNull().defaultNow(),
    settledAt: time("settled_at"),
  },
  (table) => [
    index("spend_entries_created_at").on(table.createdAt),
    index("spend_entries_task_key").on(table.task, table.key),
    uniqueIndex("spend_entries_one_held")
      .on(table.task, table.key)
      .where(sql`${table.status} = 'held'`),
    uniqueIndex("spend_entries_one_bill")
      .on(table.service, table.key)
      .where(sql`${table.task} is null`),
    check(
      "spend_entries_service",
      sql`${table.service} in ('openrouter', 'browser-run', 'email', 'neon', 'other')`
    ),
    check(
      "spend_entries_status",
      sql`${table.status} in ('held', 'unknown', 'settled')`
    ),
    check("spend_entries_micros", sql`${table.micros} >= 0`),
  ]
)

// Sign-in (SPEC-foundation C1). Better Auth reads and writes these seven: their
// columns are its columns (auth/tables.test.ts), the rules are ours.

const ownerId = () =>
  uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" })
const createdAndUpdated = {
  createdAt: time("created_at").notNull().defaultNow(),
  updatedAt: time("updated_at").notNull().defaultNow(),
}

/** The owner: one row at most. Only the setup command can add it, the app's
 *  role has no right to (the migration). */
export const users = pgTable(
  "users",
  {
    id: id(),
    name: text("name").notNull(),
    email: text("email").notNull().unique(),
    emailVerified: boolean("email_verified").notNull().default(false),
    image: text("image"),
    ...createdAndUpdated,
    twoFactorEnabled: boolean("two_factor_enabled").notNull().default(false),
  },
  () => [uniqueIndex("users_one_owner").on(sql`(true)`)]
)

export const sessions = pgTable(
  "sessions",
  {
    id: id(),
    expiresAt: time("expires_at").notNull(),
    token: text("token").notNull().unique(),
    ...createdAndUpdated,
    ipAddress: text("ip_address"),
    userAgent: text("user_agent"),
    userId: ownerId(),
    /** How the owner signed in. Ours, not Better Auth's. */
    method: text("method", { enum: ["passkey", "password"] }).notNull(),
  },
  (table) => [
    index("sessions_user_id").on(table.userId),
    check("sessions_method", sql`${table.method} in ('passkey', 'password')`),
  ]
)

/** The password's hash. The tokens are for signing in with another company's
 *  account, which Driftnet doesn't have: always empty. */
export const accounts = pgTable(
  "accounts",
  {
    id: id(),
    accountId: text("account_id").notNull(),
    providerId: text("provider_id").notNull(),
    userId: ownerId(),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: time("access_token_expires_at"),
    refreshTokenExpiresAt: time("refresh_token_expires_at"),
    scope: text("scope"),
    password: text("password"),
    ...createdAndUpdated,
  },
  (table) => [index("accounts_user_id").on(table.userId)]
)

/** Things that wait for the owner: a code to type, a device to trust, a link
 *  to open. */
export const verifications = pgTable(
  "verifications",
  {
    id: id(),
    identifier: text("identifier").notNull(),
    value: text("value").notNull(),
    expiresAt: time("expires_at").notNull(),
    ...createdAndUpdated,
  },
  (table) => [index("verifications_identifier").on(table.identifier)]
)

/** The authenticator app. The secret and the backup codes are encrypted with
 *  BETTER_AUTH_SECRET. */
export const twoFactors = pgTable("two_factors", {
  id: id(),
  secret: text("secret").notNull(),
  backupCodes: text("backup_codes").notNull(),
  userId: ownerId().unique(),
  verified: boolean("verified").notNull().default(false),
  failedVerificationCount: integer("failed_verification_count")
    .notNull()
    .default(0),
  lockedUntil: time("locked_until"),
})

/** The owner's passkeys: only the public halves, no use to a thief. */
export const passkeys = pgTable(
  "passkeys",
  {
    id: id(),
    /** The owner's own name for it. */
    name: text("name"),
    publicKey: text("public_key").notNull(),
    userId: ownerId(),
    credentialID: text("credential_id").notNull().unique(),
    /** How often it was used, if it counts at all: a copy would fall behind. */
    counter: integer("counter").notNull(),
    deviceType: text("device_type").notNull(),
    backedUp: boolean("backed_up").notNull(),
    transports: text("transports"),
    createdAt: time("created_at").defaultNow(),
    /** What kind of device or password manager keeps it. */
    aaguid: text("aaguid"),
  },
  (table) => [index("passkeys_user_id").on(table.userId)]
)

/** How often an address tried something lately. */
export const rateLimits = pgTable("rate_limits", {
  id: id(),
  /** `<IP address>|<path>` */
  key: text("key").notNull().unique(),
  count: integer("count").notNull(),
  lastRequest: bigint("last_request", { mode: "number" }).notNull(),
})
