import { Hono, type Context } from "hono"
import { bodyLimit } from "hono/body-limit"
import { fromOtherSite } from "#/lib/other-site"
import { TOKEN_HEADER } from "#/lib/turnstile"
import {
  hasSessionCookie,
  log,
  waitsForCode,
  type AuthConfig,
} from "#/modules/foundation"
import { apiError, isJson } from "./json-api"
import { rateKey, rateLimited, type Limiter } from "./rate-limit"

/**
 * /api/auth/* (DN-17): the few Better Auth endpoints the sign-in screen
 * uses, and nothing else it has or gets with an update. Same-origin JSON
 * only, 4 kB at most. Cloudflare's limit per client IP answers before the
 * database is asked, and so does a call that can't succeed as it is: most
 * strangers' never wake the database. One with a made-up token does, since
 * Better Auth counts the tries there before it asks Turnstile.
 */

export type AuthEnv = {
  // The two secrets: Worker secrets (env.ts); locally from .env.
  Bindings: {
    SIGN_IN_LIMITER: Limiter
    BETTER_AUTH_SECRET?: string
    TURNSTILE_SECRET_KEY?: string
  }
}

/** Better Auth, with the app's database (src/server.ts). */
export type AskAuth = (
  request: Request,
  secrets: Pick<AuthConfig, "secret" | "turnstileSecret">
) => Promise<Response>

type Call = Context<AuthEnv>

/** For a call that can't succeed: what Better Auth would say to it. */
type Early = (c: Call) => Promise<Response | undefined>

const needsToken: Early = async (c) =>
  c.req.header(TOKEN_HEADER)
    ? undefined
    : c.json({ code: "MISSING_RESPONSE" }, 400)

const needsPasswordFirst: Early = async (c) =>
  (await waitsForCode(c.req.raw, c.env.BETTER_AUTH_SECRET))
    ? undefined
    : c.json({ code: "INVALID_TWO_FACTOR_COOKIE" }, 401)

const needsSession: Early = async (c) =>
  (await hasSessionCookie(c.req.raw, c.env.BETTER_AUTH_SECRET))
    ? undefined
    : c.json({ success: true })

/** What each endpoint needs, and the step of a password sign-in it
 *  finishes. */
const STEPS = [
  ["/sign-in/email", needsToken, "trusted-device"],
  ["/two-factor/verify-totp", needsPasswordFirst, "totp"],
  ["/two-factor/verify-backup-code", needsPasswordFirst, "backup-code"],
] as const

const MAX_BODY = 4 * 1024
const TOO_MANY = "Too many tries. Wait a moment."

function tooManyTries(retryAfterSeconds?: number) {
  log.warn("foundation.sign-in.rate-limited")
  return rateLimited(TOO_MANY, retryAfterSeconds)
}

/** A copy's JSON, or nothing: the answer itself still goes to the browser. */
async function peek(response: Response): Promise<Record<string, unknown>> {
  const body: unknown = await response
    .clone()
    .json()
    .catch(() => undefined)
  return body !== null && typeof body === "object" ? { ...body } : {}
}

/** `INVALID_CODE` → `invalid-code`: Better Auth's own words, never input. */
const reasonOf = (code: unknown) =>
  typeof code === "string" && /^[A-Z_]{1,60}$/.test(code)
    ? code.toLowerCase().replaceAll("_", "-")
    : "unknown"

async function reportSignIn(
  response: Response,
  step: (typeof STEPS)[number][2]
) {
  const method = "password"
  const body = await peek(response)
  if (!response.ok)
    log.warn("foundation.sign-in.failed", {
      method,
      reason: reasonOf(body["code"]),
    })
  else if (body["twoFactorRedirect"])
    log.info("foundation.sign-in.password-accepted")
  else log.info("foundation.sign-in.succeeded", { method, with: step })
}

export function createAuthRoutes(askAuth: AskAuth) {
  const app = new Hono<AuthEnv>()
    .use(async (c, next) => {
      if (fromOtherSite(c.req.url, c.req.header()))
        return c.json(apiError("FORBIDDEN", "Not from another site."), 403)
      // Hono reads the address decoded, the library as it was sent: with a %
      // in it, its own rules for that endpoint might not see it.
      return new URL(c.req.url).pathname.includes("%") ? c.notFound() : next()
    })
    // The library would answer 400: this one is ours to say, and to log.
    .post("/sign-up/*", (c) => {
      log.warn("foundation.sign-up.refused")
      return c.json(apiError("FORBIDDEN", "Driftnet has one owner."), 403)
    })

  const ask = async (c: Call, early: Early) => {
    const key = rateKey(c.req.header("cf-connecting-ip"))
    const { success } = await c.env.SIGN_IN_LIMITER.limit({ key })
    if (!success) return tooManyTries()
    const refused = await early(c)
    if (refused) return refused
    const response = await askAuth(c.req.raw, {
      secret: c.env.BETTER_AUTH_SECRET,
      turnstileSecret: c.env.TURNSTILE_SECRET_KEY,
    })
    return response.status === 429
      ? tooManyTries(Number(response.headers.get("x-retry-after")) || undefined)
      : response
  }
  const jsonOnly = [
    async (c: Call, next: () => Promise<void>) => {
      if (!isJson(c.req.header("content-type")))
        return c.json(apiError("VALIDATION_FAILED", "Send JSON."), 415)
      return next()
    },
    bodyLimit({
      maxSize: MAX_BODY,
      onError: (c) => c.json(apiError("VALIDATION_FAILED", "Too long."), 413),
    }),
  ] as const

  for (const [path, early, step] of STEPS)
    app.post(path, ...jsonOnly, async (c) => {
      const response = await ask(c, early)
      if (response.status !== 429) await reportSignIn(response, step)
      return response
    })
  return app.post("/sign-out", ...jsonOnly, async (c) => {
    const response = await ask(c, needsSession)
    if (response.ok) log.info("foundation.sign-out.completed")
    return response
  })
}
