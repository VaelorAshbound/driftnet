// Schemas the UI shares with the server (SPEC-foundation C0: no server
// imports here, it ships to the browser).
import { oc, type ErrorMap } from "@orpc/contract"
import { z } from "zod"
import { idSchema, type Id } from "#/lib/ids.ts"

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
