// The owner's sign-in (DN-17): Better Auth, set up so that a password alone
// never makes a session. Which of its endpoints are reachable at all is
// src/server/auth.ts.
import { betterAuth } from "better-auth/minimal"
import { captcha } from "better-auth/plugins/captcha"
import { twoFactor } from "better-auth/plugins/two-factor"
import { SIGN_IN_ACTION, TEST_SECRET_KEY } from "#/lib/turnstile.ts"
import { log } from "../log.ts"
import type { sessions } from "../schema.ts"
import { authAdapter, type AuthDatabase } from "./adapter.ts"

export type SignInMethod = (typeof sessions.$inferSelect)["method"]

/** Ten wrong codes in all, over any number of tries at the password, lock
 *  the second step for this long. */
export const SECOND_STEP_LOCK_SECONDS = 15 * 60

/** What may make a session, and how it is signed in then. A new way in
 *  makes none until it is here. */
const METHOD_BY_PATH = new Map<string, SignInMethod>([
  // Only for a trusted device: otherwise the plugin takes it back at once.
  ["/sign-in/email", "password"],
  ["/two-factor/verify-totp", "password"],
  ["/two-factor/verify-backup-code", "password"],
])

const FIVE_A_MINUTE = { window: 60, max: 5 }

/** Over https the names start with "__Host-": the browser takes such a cookie
 *  only from this very host. One with Better Auth's own "__Secure-" can come
 *  from any site under our domain, which could keep the owner signed out. */
function cookiesOf(origin: string) {
  const secure = origin.startsWith("https:")
  return {
    cookiePrefix: secure ? "__Host-driftnet" : "driftnet",
    // Or it puts its own in front.
    useSecureCookies: false,
    defaultCookieAttributes: { secure },
  }
}

export type AuthConfig = {
  db: AuthDatabase
  /** BETTER_AUTH_SECRET (env.ts). */
  secret: string | undefined
  /** TURNSTILE_SECRET_KEY (env.ts). Without it no password is looked at. */
  turnstileSecret?: string | undefined
}

/** Every guess at the password needs a fresh token from Turnstile, made for
 *  this step on this site. The test key's answers name neither. */
const turnstile = (secretKey: string, origin: string) =>
  captcha({
    provider: "cloudflare-turnstile",
    endpoints: ["/sign-in/email"],
    secretKey,
    ...(secretKey !== TEST_SECRET_KEY && {
      expectedAction: SIGN_IN_ACTION,
      allowedHostnames: [new URL(origin).hostname],
    }),
  })

/** Made anew for each request: in a Worker, a promise that one request
 *  started can't be waited for by another. */
export function createAuth(
  { db, secret, turnstileSecret = "" }: AuthConfig,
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
    emailAndPassword: { enabled: true, disableSignUp: true },
    plugins: [
      turnstile(turnstileSecret, origin),
      twoFactor({
        accountLockout: { durationSeconds: SECOND_STEP_LOCK_SECONDS },
      }),
    ],
    session: {
      additionalFields: {
        method: { type: "string", required: true, input: false },
      },
    },
    databaseHooks: {
      session: {
        create: {
          async before(session, ctx) {
            const method = METHOD_BY_PATH.get(ctx?.path ?? "")
            const refuse = (reason: string) => {
              log.error("foundation.sign-in.refused", { reason })
              return false as const
            }
            if (!ctx || !method) return refuse("unknown-way-in")
            // The plugin asks for a code only when this is on.
            const user = await ctx.context.internalAdapter.findUserById(
              session.userId
            )
            if (!user || !("twoFactorEnabled" in user && user.twoFactorEnabled))
              return refuse("no-second-step")
            return { data: { ...session, method } }
          },
        },
      },
    },
    rateLimit: {
      // Off in development by default.
      enabled: true,
      storage: "database",
      customRules: {
        "/sign-in/email": FIVE_A_MINUTE,
        "/two-factor/*": FIVE_A_MINUTE,
      },
    },
    advanced: {
      ...cookiesOf(origin),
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
      // Not its other arguments: they can hold anything.
      log: (_level, message) =>
        log.error("foundation.auth.library-error", { message }),
    },
    telemetry: { enabled: false },
  })
}

/** Answers one request with Better Auth. */
export const handleAuth = async (
  config: AuthConfig,
  request: Request
): Promise<Response> =>
  createAuth(config, new URL(request.url).origin).handler(request)
