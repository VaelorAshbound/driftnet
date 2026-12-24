import { Hono, type Context } from "hono"
import { bodyLimit } from "hono/body-limit"
import { fromOtherSite } from "#/lib/other-site"
import { TOKEN_HEADER } from "#/lib/turnstile"
import {
  hasSessionCookie,
  log,
  passkeyRows,
  waitsForCode,
  waitsForPasskey,
  type AuthConfig,
  type Notice,
} from "#/modules/foundation"
import { apiError, isJson } from "./json-api"
import { rateKey, rateLimited, type Limiter } from "./rate-limit"

/**
 * /api/auth/* (DN-17): the few Better Auth endpoints the sign-in screen
 * uses, and nothing else it has or gets with an update. Same-origin JSON
 * only, 4 kB at most. Cloudflare's limit per client IP answers before the
 * database is asked, and so does a call that can't succeed as it is. Two of
 * a stranger's do wake the database: a password with a made-up token, since
 * Better Auth counts the tries there before it asks Turnstile, and asking for
 * a passkey's challenge, which is a row.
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

const needsChallenge: Early = async (c) =>
  (await waitsForPasskey(c.req.raw, c.env.BETTER_AUTH_SECRET))
    ? undefined
    : c.json({ code: "CHALLENGE_NOT_FOUND" }, 400)

const needsNothing: Early = async () => undefined

/** `otherwise`: the answer when nobody is signed in on this browser. */
const needsSession =
  (otherwise: (c: Call) => Response): Early =>
  async (c) =>
    (await hasSessionCookie(c.req.raw, c.env.BETTER_AUTH_SECRET))
      ? undefined
      : otherwise(c)

const needsOwner = needsSession((c) => c.json({ code: "UNAUTHORIZED" }, 401))

/** What each endpoint needs, and how the owner signs in when it is the last
 *  step of that. */
const STEPS = [
  ["/sign-in/email", needsToken, "password", "trusted-device"],
  ["/two-factor/verify-totp", needsPasswordFirst, "password", "totp"],
  [
    "/two-factor/verify-backup-code",
    needsPasswordFirst,
    "password",
    "backup-code",
  ],
  ["/passkey/verify-authentication", needsChallenge, "passkey", "passkey"],
] as const

/** What the owner does with a passkey, as the log calls it. */
const PASSKEY_CHANGES = [
  ["/passkey/verify-registration", "registered"],
  ["/passkey/update-passkey", "renamed"],
  ["/passkey/delete-passkey", "removed"],
] as const
type PasskeyChange = (typeof PASSKEY_CHANGES)[number][1]
/** Those that a thief would make. */
const PASSKEY_NOTICES = new Map<PasskeyChange, Notice>([
  ["registered", "passkeyAdded"],
  ["removed", "passkeyRemoved"],
])

/** What else changes the account: how the log calls it, and what the owner
 *  hears of it. */
const ACCOUNT_CHANGES = [
  ["/reset-password", needsNothing, "password", "reset", "passwordChanged"],
  ["/change-password", needsOwner, "password", "changed", "passwordChanged"],
  [
    "/two-factor/generate-backup-codes",
    needsOwner,
    "backup-codes",
    "renewed",
    "codesChanged",
  ],
] as const

/** The password's ten minutes are over: no code was looked at. */
const EXPIRED_STEP = "INVALID_TWO_FACTOR_COOKIE"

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
  method: (typeof STEPS)[number][2],
  step: (typeof STEPS)[number][3]
) {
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

async function reportRefused(
  response: Response,
  what: "passkey" | "password" | "backup-codes",
  wanted: string
) {
  const { code } = await peek(response)
  log.warn(`foundation.${what}.refused`, { wanted, reason: reasonOf(code) })
}

export function createAuthRoutes(
  askAuth: AskAuth,
  /** Mails the owner about it, after the answer. */
  tell: (notice: Notice) => Promise<void>
) {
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

  for (const [path, early, method, step] of STEPS)
    app.post(path, ...jsonOnly, async (c) => {
      const response = await ask(c, early)
      if (response.status !== 429) await reportSignIn(response, method, step)
      const isWrongCode =
        early === needsPasswordFirst && response.status === 401
      if (isWrongCode && (await peek(response))["code"] !== EXPIRED_STEP)
        await tell("wrongCode")
      return response
    })
  for (const [path, change] of PASSKEY_CHANGES)
    app.post(path, ...jsonOnly, async (c) => {
      const response = await ask(c, needsOwner)
      const notice = PASSKEY_NOTICES.get(change)
      if (response.ok) {
        log.info(`foundation.passkey.${change}`)
        if (notice) await tell(notice)
      } else if (response.status !== 429)
        await reportRefused(response, "passkey", change)
      return response
    })
  for (const [path, early, what, change, notice] of ACCOUNT_CHANGES)
    app.post(path, ...jsonOnly, async (c) => {
      const response = await ask(c, early)
      if (response.ok) {
        log.info(`foundation.${what}.${change}`)
        await tell(notice)
      } else if (response.status !== 429)
        await reportRefused(response, what, change)
      return response
    })
  app.post("/request-password-reset", ...jsonOnly, async (c) => {
    const response = await ask(c, needsToken)
    // Whether it was the owner's address is nobody's business.
    if (response.ok) log.info("foundation.password.reset-asked")
    return response
  })
  app
    .get("/passkey/generate-authenticate-options", (c) => ask(c, needsNothing))
    .get("/passkey/list-user-passkeys", async (c) => {
      const response = await ask(c, needsOwner)
      if (!response.ok) return response
      // Its headers too: they may renew the session's cookie.
      return Response.json(passkeyRows(await response.json()), response)
    })
    .get("/passkey/generate-register-options", async (c) => {
      const response = await ask(c, needsOwner)
      if (!response.ok && response.status !== 429)
        await reportRefused(response, "passkey", "registered")
      return response
    })
  return app.post("/sign-out", ...jsonOnly, async (c) => {
    const response = await ask(
      c,
      needsSession((c) => c.json({ success: true }))
    )
    if (response.ok) log.info("foundation.sign-out.completed")
    return response
  })
}
