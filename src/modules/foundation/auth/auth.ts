// The owner's sign-in (DN-17): Better Auth, set up so that a password alone
// never makes a session. Which of its endpoints are reachable at all is
// src/server/auth.ts.
import {
  APIError,
  createAuthMiddleware,
  freshSessionMiddleware,
} from "better-auth/api"
import { betterAuth } from "better-auth/minimal"
import { twoFactor } from "better-auth/plugins/two-factor"
import { log } from "../log.ts"
import type { Mailer } from "../mail/send.ts"
import { authAdapter, type AuthDatabase, type AuthQueries } from "./adapter.ts"
import { cookiesOf } from "./cookie.ts"
import { isOdd, passkeysFor } from "./passkey.ts"
import { resetLinkMark } from "./links.ts"
import { linkIsTooMany, mailResetLink } from "./password.ts"
import { sessionRules } from "./session-rules.ts"
import { turnstile } from "./turnstile.ts"

/** Ten wrong codes in all, over any number of tries at the password, lock
 *  the second step for this long. */
const SECOND_STEP_LOCK_SECONDS = 15 * 60

const NEEDS_FRESH = new Set([
  "/passkey/delete-passkey",
  "/two-factor/generate-backup-codes",
])

const FIVE_A_MINUTE = { window: 60, max: 5 }
/** Nothing to guess here, but each challenge is a row in the database. */
const TEN_A_MINUTE = { window: 60, max: 10 }

/** How long after signing in the owner may do what a thief would. */
export const FRESH_SECONDS = 15 * 60

export type AuthConfig = {
  db: AuthDatabase
  /** BETTER_AUTH_SECRET (env.ts). */
  secret: string | undefined
  /** TURNSTILE_SECRET_KEY (env.ts). Without it no password is looked at. */
  turnstileSecret?: string | undefined
  /** Without it a forgotten password stays forgotten. */
  mailer?: Mailer | undefined
}

/** Made anew for each request: in a Worker, a promise that one request
 *  started can't be waited for by another. */
export function createAuth(
  {
    db,
    secret,
    turnstileSecret = "",
    mailer,
  }: Omit<AuthConfig, "db"> & { db: AuthQueries },
  origin: string
) {
  // Better Auth would go on with a default one that anybody can look up.
  if (!secret || secret.length < 32)
    throw new Error("BETTER_AUTH_SECRET is missing or shorter than 32")
  return betterAuth({
    appName: "Driftnet",
    baseURL: origin,
    secret,
    database: authAdapter(db),
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: 12,
      resetPasswordTokenExpiresIn: 60 * 60,
      ...(mailer && { sendResetPassword: mailResetLink(db, mailer, origin) }),
    },
    // A link's token is as good as the password: what is kept isn't it.
    verification: {
      storeIdentifier: {
        default: "plain",
        overrides: { "reset-password": { hash: resetLinkMark } },
      },
    },
    plugins: [
      turnstile(turnstileSecret, origin),
      twoFactor({
        accountLockout: { durationSeconds: SECOND_STEP_LOCK_SECONDS },
      }),
      passkeysFor(origin),
    ],
    hooks: {
      before: createAuthMiddleware(async (ctx) => {
        if (isOdd(ctx.path, ctx.body))
          throw new APIError("BAD_REQUEST", { code: "VALIDATION_ERROR" })
        // The plugins ask for a recent sign-in only to add a passkey.
        if (NEEDS_FRESH.has(ctx.path)) await freshSessionMiddleware(ctx)
      }),
    },
    session: {
      freshAge: FRESH_SECONDS,
      additionalFields: {
        method: { type: "string", required: true, input: false },
      },
    },
    databaseHooks: {
      verification: {
        create: {
          /** One that isn't kept isn't mailed, and the answer is the same. */
          async before(_verification, ctx) {
            if (ctx?.path !== "/request-password-reset") return
            if (!(await linkIsTooMany(db))) return
            log.warn("foundation.mail.held-back")
            return false
          },
          /** The old ones go. Better Auth clears them after a password only,
           *  and anybody may ask for a passkey's challenge. It is no reason
           *  to fail: adapter.ts has logged it. */
          async after(_verification, ctx) {
            await ctx?.context.adapter
              .deleteMany({
                model: "verification",
                where: [
                  { field: "expiresAt", operator: "lt", value: new Date() },
                ],
              })
              .catch(() => undefined)
          },
        },
      },
      session: sessionRules(secret),
    },
    rateLimit: {
      // Off in development by default.
      enabled: true,
      storage: "database",
      customRules: {
        "/sign-in/email": FIVE_A_MINUTE,
        "/request-password-reset": FIVE_A_MINUTE,
        "/reset-password": FIVE_A_MINUTE,
        "/change-password": FIVE_A_MINUTE,
        "/two-factor/*": FIVE_A_MINUTE,
        "/passkey/*": TEN_A_MINUTE,
      },
    },
    advanced: {
      ...cookiesOf(origin),
      // A mail takes a moment: waiting for it would tell the owner's address.
      ...(mailer && { backgroundTasks: { handler: mailer.later } }),
      // Said out loud: left out, these checks are off when tests run.
      disableOriginCheck: false,
      disableCSRFCheck: false,
      database: { generateId: "uuid" },
      // Cloudflare sets it; what a visitor sends in its place is dropped.
      ipAddress: { ipAddressHeaders: ["cf-connecting-ip"] },
    },
    // Out of the handler instead of onto the console with all its fields.
    onAPIError: { throw: true },
    logger: {
      level: "error",
      // Its own words only. What comes after a colon, and its other
      // arguments, can be anything a stranger sent.
      log: (_level, message) =>
        log.error("foundation.auth.library-error", {
          message: message.split(":", 1)[0],
        }),
    },
    telemetry: { enabled: false },
  })
}
