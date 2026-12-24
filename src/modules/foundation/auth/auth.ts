// The owner's sign-in (DN-17): Better Auth, set up so that a password alone
// never makes a session. Which of its endpoints are reachable at all is
// src/server/auth.ts.
import { betterAuth } from "better-auth/minimal"
import { captcha } from "better-auth/plugins/captcha"
import { twoFactor } from "better-auth/plugins/two-factor"
import { LIVE_HOST, SIGN_IN_ACTION, TEST_SECRET_KEY } from "#/lib/turnstile.ts"
import { log } from "../log.ts"
import type { sessions } from "../schema.ts"
import { authAdapter, type AuthDatabase, type AuthQueries } from "./adapter.ts"
import { cookiesOf } from "./cookie.ts"
import { secondStep } from "./second-step.ts"

export type SignInMethod = (typeof sessions.$inferSelect)["method"]

/** Ten wrong codes in all, over any number of tries at the password, lock
 *  the second step for this long. */
const SECOND_STEP_LOCK_SECONDS = 15 * 60

/** What may make a session, and how it is signed in then. A new way in
 *  makes none until it is here. */
const METHOD_BY_PATH = new Map<string, SignInMethod>([
  // Only for a trusted device: otherwise the plugin takes it back at once.
  ["/sign-in/email", "password"],
  ["/two-factor/verify-totp", "password"],
  ["/two-factor/verify-backup-code", "password"],
])

const FIVE_A_MINUTE = { window: 60, max: 5 }

export type AuthConfig = {
  db: AuthDatabase
  /** BETTER_AUTH_SECRET (env.ts). */
  secret: string | undefined
  /** TURNSTILE_SECRET_KEY (env.ts). Without it no password is looked at. */
  turnstileSecret?: string | undefined
}

/** Every guess at the password needs a fresh token from Turnstile, made for
 *  this step on this site. The published test key says yes to any, and its
 *  answers name neither: on the live app it counts as no key at all. */
function turnstile(secretKey: string, origin: string) {
  const { hostname } = new URL(origin)
  const isTest = secretKey === TEST_SECRET_KEY
  return captcha({
    provider: "cloudflare-turnstile",
    endpoints: ["/sign-in/email"],
    secretKey:
      isTest && hostname.replace(/\.$/, "") === LIVE_HOST ? "" : secretKey,
    ...(!isTest && {
      expectedAction: SIGN_IN_ACTION,
      allowedHostnames: [hostname],
    }),
  })
}

/** Made anew for each request: in a Worker, a promise that one request
 *  started can't be waited for by another. */
export function createAuth(
  {
    db,
    secret,
    turnstileSecret = "",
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

/** Answers one request with Better Auth. */
export async function handleAuth(
  config: AuthConfig,
  request: Request
): Promise<Response> {
  const { origin, pathname } = new URL(request.url)
  const ask = (db: AuthQueries) =>
    createAuth({ ...config, db }, origin).handler(request)
  return pathname.startsWith("/api/auth/two-factor/")
    ? secondStep(config.db, request, ask)
    : ask(config.db)
}
