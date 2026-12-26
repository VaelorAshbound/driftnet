// Every table that holds personal data, in one place (SPEC-foundation §7), so
// export and delete can find all of it. A column whose name looks personal
// must be listed here, or in notPersonal with a reason; the inventory test
// fails otherwise, and also when an entry names a column that doesn't exist.

/** The 14 module ids of CAPABILITY-MAP.md (a test keeps them in step). */
export const MODULE_IDS = [
  "foundation",
  "leads",
  "sources-jobs",
  "sources-places",
  "audit",
  "contacts",
  "scoring",
  "showcase",
  "proof-pages",
  "outreach",
  "inbox",
  "pipeline",
  "public-audit",
  "radar",
] as const
export type ModuleId = (typeof MODULE_IDS)[number]

export type PersonalTable = {
  table: string
  module: ModuleId
  columns: readonly string[]
  purpose: string
  /** What a delete request does to the row. */
  erase: "delete" | "anonymize"
}

export type Inventory = {
  personal: readonly PersonalTable[]
  notPersonal: readonly { table: string; column: string; why: string }[]
}

export type TableShape = { table: string; columns: readonly string[] }

/** Tables are added by the task that creates them. */
export const PERSONAL_DATA: Inventory = {
  personal: [
    {
      table: "users",
      module: "foundation",
      columns: ["name", "email", "image"],
      purpose: "the owner's account: signing in, and mail about it",
      erase: "delete",
    },
    {
      table: "sessions",
      module: "foundation",
      columns: ["ip_address", "user_agent"],
      purpose: "the owner's list of signed-in devices, to spot a stranger's",
      erase: "delete",
    },
    {
      table: "passkeys",
      module: "foundation",
      columns: ["name"],
      purpose: "the owner's own name for a passkey, to tell them apart",
      erase: "delete",
    },
    {
      table: "push_subscriptions",
      module: "foundation",
      columns: ["endpoint", "p256dh", "auth", "device_label"],
      purpose: "where the owner's notifications go, a row per browser",
      erase: "delete",
    },
    {
      table: "verifications",
      module: "foundation",
      columns: ["value"],
      purpose:
        "the owner's email while they make a passkey, and the new one while they change it; an unfinished one's row goes with the next sign-in",
      erase: "delete",
    },
    {
      table: "settings",
      module: "foundation",
      columns: ["value"],
      purpose:
        "the owner's names, company address, offers, goals and hours, to put in mails, contracts and proof pages",
      erase: "delete",
    },
    {
      table: "spend_entries",
      module: "foundation",
      columns: ["answer"],
      purpose:
        "what a model answered, a draft to somebody for example, so that a retry isn't paid twice; gone after a week. The row stays: it is what the cap counts",
      erase: "anonymize",
    },
    {
      table: "rate_limits",
      module: "foundation",
      columns: ["key"],
      purpose:
        "count tries per IP address; old rows go with the next count of anyone",
      erase: "delete",
    },
    {
      table: "leads",
      module: "leads",
      columns: ["name", "website"],
      purpose: "who might need the owner's work",
      erase: "delete",
    },
    {
      table: "lead_keys",
      module: "leads",
      columns: ["value"],
      purpose:
        "what a lead is recognised by (a site, an address, an account), so that one found twice is one lead",
      erase: "delete",
    },
    {
      table: "lead_sightings",
      module: "leads",
      columns: [
        "name",
        "website",
        "email",
        "profile",
        "title",
        "text",
        "url",
        "facts",
      ],
      purpose:
        "what a source showed in public about a lead: the reason to write to them, and where it was found",
      erase: "delete",
    },
    {
      table: "lead_events",
      module: "leads",
      columns: ["title", "detail"],
      purpose: "what happened with a lead, for the owner to read",
      erase: "delete",
    },
    {
      table: "lead_joins",
      module: "leads",
      columns: ["website"],
      purpose:
        "what a lead had before another was joined into it, to undo that",
      erase: "delete",
    },
    {
      table: "lead_notes",
      module: "leads",
      columns: ["text"],
      purpose: "what the owner wants to remember about a lead",
      erase: "delete",
    },
  ],
  notPersonal: [
    {
      table: "held_notifications",
      column: "body",
      why: "counts, never who: it goes through Google's push service",
    },
    { table: "users", column: "email_verified", why: "a yes or no" },
    { table: "leads", column: "has_no_website", why: "a yes or no" },
    { table: "lead_joins", column: "has_no_website", why: "a yes or no" },
    {
      table: "lead_tombstones",
      column: "hash",
      why: "made with a secret key: it can't be turned back, or tried against names",
    },
    {
      table: "idempotency_keys",
      column: "payload_hash",
      why: "a one-way hash, only compared with a retry's, gone after 30 days",
    },
    {
      table: "job_runs",
      column: "payload",
      why: "ids of what a job works on, gone once it is done",
    },
    {
      table: "job_runs",
      column: "payload_hash",
      why: "a one-way hash of those ids",
    },
    {
      table: "spend_entries",
      column: "note",
      why: "what was paid for, in our own words",
    },
  ],
}

const PERSONAL_LOOKING = new RegExp(
  "(^|_)(" +
    [
      "e?mail",
      "phone",
      "mobile",
      "name",
      "address",
      "street",
      "postal",
      "zip",
      "ip",
      "user_agent",
      "linkedin",
      "twitter",
      "bluesky",
      "handle",
      "contact",
      "birth",
      "dob",
      "body",
      "message",
      "payload",
      "raw",
      "notes?",
      "snippet",
      "signature",
      "website",
      "city",
      "lat",
      "lng",
      "latitude",
      "longitude",
      "geo",
      "location",
      "photo",
      "avatar",
      "iban",
      "vat",
    ].join("|") +
    ")s?(_|$)",
  "i"
)

/** `ipAddress` and `ip_address` alike: camelCase becomes snake_case. */
const looksPersonal = (column: string) =>
  PERSONAL_LOOKING.test(column.replace(/([a-z0-9])([A-Z])/g, "$1_$2"))

const keysOf = (table: string, columns: readonly string[]) =>
  columns.map((column) => `${table}.${column}`)

export function checkInventory(
  tables: readonly TableShape[],
  inventory: Inventory
): string[] {
  const classified = new Set([
    ...inventory.personal.flatMap((t) => keysOf(t.table, t.columns)),
    ...inventory.notPersonal.map((n) => `${n.table}.${n.column}`),
  ])
  const existing = new Set(tables.flatMap((t) => keysOf(t.table, t.columns)))
  const personalLooking = new Set(
    tables.flatMap((t) => keysOf(t.table, t.columns.filter(looksPersonal)))
  )
  const missing = [...personalLooking]
    .filter((key) => !classified.has(key))
    .map(
      (key) =>
        `${key} looks personal: list it in PERSONAL_DATA (or notPersonal with a reason)`
    )
  const stale = [...classified]
    .filter((key) => !existing.has(key))
    .map((key) => `${key} is listed but no such column exists`)
  return [...missing, ...stale]
}
