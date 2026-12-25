// Schemas the UI shares with the server (SPEC-foundation C0: no server
// imports here, it ships to the browser).
import { oc, type ErrorMap } from "@orpc/contract"
import { z } from "zod"
import { idSchema, type Id } from "#/lib/ids.ts"
import { PageInput, pageSchema } from "#/lib/page.ts"
import { isReadable } from "#/lib/readable.ts"
import { isTimeZone } from "#/lib/time-zone.ts"
import { MAX_CAP_CENTS } from "#/lib/spend-cap.ts"
import { PushSubscriptionInput } from "#/lib/push-subscription.ts"

/** Every error code the API answers with, its HTTP status and a default text
 *  (SPEC-foundation C0). `data` is the only extra that reaches the client. */
export const API_ERRORS = {
  UNAUTHORIZED: { status: 401, message: "Sign in first." },
  FORBIDDEN: { status: 403, message: "This isn't allowed." },
  NOT_FOUND: { status: 404, message: "There is nothing here." },
  CONFLICT: { status: 409, message: "It changed in the meantime." },
  IDEMPOTENCY_KEY_REUSED: {
    status: 422,
    message: "This key was already used for something else.",
  },
  VALIDATION_FAILED: {
    status: 422,
    message: "Some of this doesn't fit.",
    data: z.object({
      issues: z.array(
        z.object({
          path: z.array(z.union([z.string(), z.number()])).default([]),
          message: z.string(),
        })
      ),
    }),
  },
  RATE_LIMITED: {
    status: 429,
    message: "Too many tries. Wait a moment.",
    data: z.object({ retryAfterSeconds: z.int().positive() }),
  },
  /** Signed in, but too long ago for this. */
  SESSION_NOT_FRESH: {
    status: 403,
    message: "You signed in a while ago. Confirm it's you first.",
  },
  SPEND_CAP_REACHED: {
    status: 402,
    message: "This month's budget is used up.",
  },
  UPSTREAM_FAILED: { status: 502, message: "Another service failed." },
  INTERNAL: { status: 500, message: "Something went wrong." },
} as const satisfies ErrorMap
export type ApiErrorCode = keyof typeof API_ERRORS

/** Every module's contract is built from this, so each procedure's caller
 *  knows the shared errors: `contractBase.input(…).output(…)`. */
export const contractBase = oc.errors(API_ERRORS)

export type OwnerId = Id<"Owner">

/** The owner, signed in (C1). */
export const OwnerSession = z.object({
  ownerId: idSchema<"Owner">(),
  sessionId: idSchema<"Session">(),
  method: z.enum(["passkey", "password"]),
  /** Unless it is used: that renews it, once a day at most. */
  expiresAt: z.date(),
})
export type OwnerSession = z.infer<typeof OwnerSession>

/** One device the owner is signed in on (DN-19). */
export const SignedInDevice = z.object({
  sessionId: idSchema<"Session">(),
  /** "Chrome on Android" */
  device: z.string(),
  /** To the day: a session in use is renewed once a day. */
  lastSeenAt: z.date(),
  isCurrent: z.boolean(),
})
export type SignedInDevice = z.infer<typeof SignedInDevice>

const Email = z.email().max(254).toLowerCase()

/** What the owner signs in with (DN-19). */
export const Account = z.object({
  email: z.string(),
  backupCodesLeft: z.int().nonnegative(),
  /** Asked for, and which inbox has the link that takes it further. */
  emailChange: z
    .object({ newEmail: z.string(), waitsFor: z.enum(["old", "new"]) })
    .nullable(),
})
export type Account = z.infer<typeof Account>

/** What a link about another email did. */
export const EmailLinkResult = z.object({
  result: z.enum(["sent-to-new", "changed", "expired"]),
})
export type EmailLinkResult = z.infer<typeof EmailLinkResult>

/** Each time a background job was asked for (C3). */
export const JobRun = z.object({
  runId: idSchema<"JobRun">(),
  jobId: z.string(),
  title: z.string(),
  /** "queued" with an attempt behind it waits to try again. */
  status: z.enum(["queued", "running", "done", "skipped", "failed"]),
  attempt: z.int().nonnegative(),
  maxAttempts: z.int().nonnegative(),
  createdAt: z.date(),
  dueAt: z.date(),
  startedAt: z.date().nullable(),
  endedAt: z.date().nullable(),
  /** What it did, or why there was nothing to do. */
  summary: z.string().nullable(),
  errorCode: z.string().nullable(),
  errorText: z.string().nullable(),
  /** The owner has seen that it failed. */
  isDismissed: z.boolean(),
})
export type JobRun = z.infer<typeof JobRun>

export const JobsInput = PageInput.extend({
  /** Failed ones nobody dismissed, or those that wait or run. */
  only: z.enum(["needs-you", "unfinished"]).optional(),
  jobId: z.string().max(100).optional(),
})

export const JobsOverview = z.object({
  needsYou: z.int().nonnegative(),
  unfinished: z.int().nonnegative(),
  /** How long nothing moves by itself: 0 while something waits its turn or
   *  runs. Not a moment, because the device's clock may be wrong. */
  quietForMs: z.int().nonnegative(),
  /** Every job there is, and when one that runs by itself does. */
  jobs: z.array(
    z.object({
      jobId: z.string(),
      title: z.string(),
      schedule: z
        .object({ every: z.enum(["hour", "day", "month"]), nextAt: z.date() })
        .nullable(),
    })
  ),
})
export type JobsOverview = z.infer<typeof JobsOverview>

const RunInput = z.object({ runId: idSchema<"JobRun">() })

// What the owner sets once and every module reads (C2). These end up in
// mails, so a line is one line: nothing in it can start a second header.
const Line = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(/^\P{Cc}*$/u)
    .refine(isReadable)
const EmptyOr = <T extends z.ZodType>(schema: T) => z.literal("").or(schema)
const WebAddress = EmptyOr(
  z
    .url({ protocol: /^https?$/ })
    .max(300)
    .regex(/^[^\p{Cc}\p{Cs}]*$/u)
)
const Clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)
const Range = (min: number, max: number) =>
  z
    .object({ min: z.int().min(min).max(max), max: z.int().min(min).max(max) })
    .refine((range) => range.min <= range.max)
/** $1 million: more is a slip of the thumb. */
const MOST_CENTS = 100_000_000

export const Offer = z.object({
  offerId: idSchema<"Offer">(),
  name: Line(80),
  priceCents: Range(0, MOST_CENTS),
  days: Range(1, 365),
})
export type Offer = z.infer<typeof Offer>

export const SettingsSections = {
  identity: z.object({
    publicName: Line(80),
    brand: Line(80),
    portfolioUrl: WebAddress,
    teamUrl: WebAddress,
    signature: z
      .string()
      .trim()
      .max(120)
      .regex(/^([^\p{Cc}\p{Cs}]*\n){0,2}[^\p{Cc}\p{Cs}]*$/u),
  }),
  company: z.object({
    registeredName: Line(120),
    postalAddress: z.object({
      street: Line(120),
      town: Line(120),
      /** Not every country has them. */
      postcode: EmptyOr(Line(20)),
      country: Line(80),
    }),
    teamLine: EmptyOr(Line(160)),
    isPastClient: z.boolean(),
  }),
  offers: z.object({ items: z.array(Offer).max(30) }),
  goals: z.object({
    /** One per milestone. */
    monthlyTargetsCents: z
      .array(z.int().positive().max(MOST_CENTS))
      .min(1)
      .max(3),
  }),
  schedule: z.object({
    timeZone: z.string().max(60).refine(isTimeZone),
    /** May run past midnight. */
    quietHours: z
      .object({ start: Clock, end: Clock })
      .refine(({ start, end }) => start !== end),
    sendWindow: z
      .object({ start: Clock, end: Clock })
      .refine(({ start, end }) => start < end),
  }),
}
export type SectionName = keyof typeof SettingsSections
export type SectionValue<S extends SectionName> = z.infer<
  (typeof SettingsSections)[S]
>

/** `value: null`: not set, or not usable any more. `version`: 0 before the
 *  first save. */
const stored = <T extends z.ZodType>(value: T) =>
  z.object({ value: value.nullable(), version: z.int().nonnegative() })

/** All but the legal name: only its own procedures say that one. */
export const Settings = z.object({
  identity: stored(SettingsSections.identity),
  company: stored(SettingsSections.company),
  offers: stored(SettingsSections.offers),
  goals: stored(SettingsSections.goals),
  schedule: stored(SettingsSections.schedule),
  isLegalNameSet: z.boolean(),
})
export type Settings = z.infer<typeof Settings>

export const LegalIdentity = z.object({ legalName: Line(200) })
export type LegalIdentity = z.infer<typeof LegalIdentity>

/** What the phone may say (C5). */
export const NotificationKind = z.enum([
  "drafts-ready",
  "reply-received",
  "payment-received",
  "job-failed",
  "system",
])
export type NotificationKind = z.infer<typeof NotificationKind>
export const NotificationPreferences = z.object({
  mutedKinds: z.array(NotificationKind).max(NotificationKind.options.length),
})

/** What the Notifications screen shows. A device's address stays with us:
 *  whoever knows it could try to send to it. */
export const PushView = z.object({
  devices: z.array(
    z.object({
      id: z.uuid(),
      label: z.string(),
      createdAt: z.date(),
      isThis: z.boolean(),
    })
  ),
  mutedKinds: NotificationPreferences.shape.mutedKinds,
  /** Of what is muted: 0 while nothing was ever chosen. */
  version: z.int().nonnegative(),
  quietHours: z
    .object({ start: z.string(), end: z.string(), timeZone: z.string() })
    .nullable(),
  quietUntil: z.date().nullable(),
})
export type PushView = z.infer<typeof PushView>
const PushDevice = z.object({ id: z.uuid() })

/** As in "2026-12". Months are UTC's. */
const Month = z.string().regex(/^20\d\d-(0[1-9]|1[0-2])$/)
const Cents = z.int().nonnegative()

/** What a month has cost (C4). */
export const SpendSummary = z.object({
  month: Month,
  /** This month first, then those that cost something. */
  months: z.array(Month),
  /** The server's clock. */
  asOf: z.date(),
  /** Of now, whatever the month: 0 while there is none. */
  capCents: Cents,
  version: z.int().nonnegative(),
  spentCents: Cents,
  /** Part of what is spent: calls of which nobody knows the cost yet count as
   *  the most they could be. */
  unknownCents: Cents,
  /** Set aside for calls that are on their way. */
  heldCents: Cents,
  heldCalls: z.int().nonnegative(),
  byService: z.array(
    z.object({
      service: z.enum(["openrouter", "browser-run", "email", "neon", "other"]),
      cents: Cents,
    })
  ),
  byTask: z.array(
    z.object({ task: z.string(), calls: z.int().nonnegative(), cents: Cents })
  ),
})
export type SpendSummary = z.infer<typeof SpendSummary>

/** The version it was changed from: anything newer is a CONFLICT. */
const expectedVersion = z.int().nonnegative()
const change = <S extends SectionName>(section: S) =>
  z.object({
    section: z.literal(section),
    /** What isn't in it stays. */
    patch: SettingsSections[section].partial() as ReturnType<
      (typeof SettingsSections)[S]["partial"]
    >,
    expectedVersion,
  })
export const SettingsChange = z.discriminatedUnion("section", [
  change("identity"),
  change("company"),
  change("offers"),
  change("goals"),
  change("schedule"),
])
const Saved = z.object({ version: z.int().positive() })

/** This module's procedures, under `foundation`. */
export const foundationContract = {
  account: {
    get: contractBase.output(Account),
    /** Mails a link to the address of now, whose link mails the new one's. */
    changeEmail: contractBase
      .input(z.object({ newEmail: Email }))
      .output(z.object({ sent: z.literal(true) })),
    cancelEmailChange: contractBase.output(
      z.object({ cancelled: z.boolean() })
    ),
    /** Public: the mail may be read where nobody is signed in. */
    followEmailLink: contractBase
      .input(z.object({ token: z.string().regex(/^[0-9a-f]{64}$/) }))
      .output(EmailLinkResult),
  },
  jobs: {
    overview: contractBase.output(JobsOverview),
    list: contractBase.input(JobsInput).output(pageSchema(JobRun)),
    get: contractBase.input(RunInput).output(JobRun),
    /** Failed runs only: any other is a CONFLICT. */
    retry: contractBase.input(RunInput).output(JobRun),
    dismiss: contractBase
      .input(RunInput.extend({ isDismissed: z.boolean() }))
      .output(JobRun),
  },
  settings: {
    get: contractBase.output(Settings),
    update: contractBase.input(SettingsChange).output(Saved),
  },
  /** Apart from the settings, so that no list of them can carry it. */
  legal: {
    get: contractBase.output(
      z.object({ legalName: z.string().nullable(), version: z.int() })
    ),
    update: contractBase
      .input(LegalIdentity.extend({ expectedVersion }))
      .output(Saved),
  },
  push: {
    /** `endpoint`: this browser's own, so that it is told which one it is. */
    get: contractBase
      .input(z.object({ endpoint: z.string().max(2048).optional() }))
      .output(PushView),
    subscribe: contractBase
      .input(
        z.object({
          subscription: PushSubscriptionInput,
          deviceLabel: z.string().trim().min(1).max(60).refine(isReadable),
        })
      )
      .output(PushDevice),
    /** `isRemoved: false` takes it back, for a day. Whether that changed
     *  anything. */
    remove: contractBase
      .input(PushDevice.extend({ isRemoved: z.boolean() }))
      .output(z.object({ changed: z.boolean() })),
    /** `expired`: that browser gets nothing any more, and is off the list. */
    test: contractBase
      .input(PushDevice)
      .output(z.object({ status: z.enum(["sent", "expired"]) })),
    setMuted: contractBase
      .input(NotificationPreferences.extend({ expectedVersion }))
      .output(Saved),
  },
  spend: {
    summary: contractBase
      .input(z.object({ month: Month.optional() }))
      .output(SpendSummary),
    setCap: contractBase
      .input(z.object({ capCents: Cents.max(MAX_CAP_CENTS), expectedVersion }))
      .output(Saved),
  },
  session: {
    current: contractBase.output(OwnerSession),
    /** This device first. */
    list: contractBase.output(z.array(SignedInDevice)),
    /** `revoked: false`: it was signed out already. */
    revoke: contractBase
      .input(z.object({ sessionId: idSchema<"Session">() }))
      .output(z.object({ revoked: z.boolean() })),
    /** All but this device, and how many that were. */
    revokeOthers: contractBase.output(z.object({ revoked: z.int() })),
  },
}

/** What the browser may send to POST /api/client-errors: no lead data. */
export const ClientErrorReport = z.strictObject({
  kind: z.enum(["error", "unhandledrejection", "boundary", "serviceworker"]),
  message: z.string().max(4000),
  route: z.string().max(500),
  /** The route whose screen failed, from its error card (DN-14). */
  routeId: z.string().max(500).optional(),
  source: z.string().max(1000).optional(),
  line: z.int().nonnegative().optional(),
  column: z.int().nonnegative().optional(),
  stack: z.string().max(8000).optional(),
})
export type ClientErrorReport = z.infer<typeof ClientErrorReport>
