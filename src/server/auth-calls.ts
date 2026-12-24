// What every call to /api/auth/* has to pass before Better Auth sees it
// (DN-17): JSON of 4 kB at most, Cloudflare's limit per client IP, and what a
// call that can succeed brings along. The endpoints: auth.ts.
import type { Context } from "hono"
import { bodyLimit } from "hono/body-limit"
import { TOKEN_HEADER } from "#/lib/turnstile"
import {
  hasSessionCookie,
  log,
  waitsForCode,
  waitsForPasskey,
  type AuthConfig,
} from "#/modules/foundation"
import { apiError, isJson } from "./json-api"
import { rateKey, rateLimited, type Limiter } from "./rate-limit"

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

export type Call = Context<AuthEnv>

/** For a call that can't succeed: what Better Auth would say to it. */
export type Early = (c: Call) => Promise<Response | undefined>

export const needsToken: Early = async (c) =>
  c.req.header(TOKEN_HEADER)
    ? undefined
    : c.json({ code: "MISSING_RESPONSE" }, 400)

export const needsPasswordFirst: Early = async (c) =>
  (await waitsForCode(c.req.raw, c.env.BETTER_AUTH_SECRET))
    ? undefined
    : c.json({ code: "INVALID_TWO_FACTOR_COOKIE" }, 401)

export const needsChallenge: Early = async (c) =>
  (await waitsForPasskey(c.req.raw, c.env.BETTER_AUTH_SECRET))
    ? undefined
    : c.json({ code: "CHALLENGE_NOT_FOUND" }, 400)

export const needsNothing: Early = async () => undefined

/** `otherwise`: the answer when nobody is signed in on this browser. */
export const needsSession =
  (otherwise: (c: Call) => Response): Early =>
  async (c) =>
    (await hasSessionCookie(c.req.raw, c.env.BETTER_AUTH_SECRET))
      ? undefined
      : otherwise(c)

export const needsOwner = needsSession((c) =>
  c.json({ code: "UNAUTHORIZED" }, 401)
)

const MAX_BODY = 4 * 1024
const TOO_MANY = "Too many tries. Wait a moment."

function tooManyTries(retryAfterSeconds?: number) {
  log.warn("foundation.sign-in.rate-limited")
  return rateLimited(TOO_MANY, retryAfterSeconds)
}

/** Better Auth's answer, or why it wasn't asked. */
export const asking = (askAuth: AskAuth) => async (c: Call, early: Early) => {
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

export const jsonOnly = [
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
