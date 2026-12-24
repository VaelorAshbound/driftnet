import { Hono } from "hono"
import { fromOtherSite } from "#/lib/other-site"
import { log, passkeyRows, type Notice } from "#/modules/foundation"
import {
  asking,
  jsonOnly,
  needsChallenge,
  needsNothing,
  needsOwner,
  needsPasswordFirst,
  needsSession,
  needsToken,
  type AskAuth,
  type AuthEnv,
} from "./auth-calls"
import { peek, reportRefused, reportSignIn } from "./auth-reports"
import { apiError } from "./json-api"

export type { AskAuth, AuthEnv } from "./auth-calls"

/**
 * /api/auth/* (DN-17): the few Better Auth endpoints the sign-in screen
 * uses, and nothing else it has or gets with an update. Same-origin JSON
 * only, 4 kB at most. Cloudflare's limit per client IP answers before the
 * database is asked, and so does a call that can't succeed as it is. Four of
 * a stranger's do wake the database: a password or a forgotten one with a
 * made-up Turnstile token, since Better Auth counts the tries there before it
 * asks Turnstile; a new password with a made-up link; and asking for a
 * passkey's challenge, which is a row.
 */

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

export function createAuthRoutes(
  askAuth: AskAuth,
  /** Mails the owner about it, after the answer. */
  tell: (notice: Notice) => Promise<void>
) {
  const ask = asking(askAuth)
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
