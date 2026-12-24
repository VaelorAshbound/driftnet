// What a new sign-in must be (DN-17): Better Auth asks here before it writes
// one, whichever of its endpoints wants to.
import type { BetterAuthOptions } from "better-auth"
import { log } from "../log.ts"
import type { sessions } from "../schema.ts"
import { SESSION_MARK } from "./cookie.ts"

type SignInMethod = (typeof sessions.$inferSelect)["method"]

/** What may make a session, and how it is signed in then. A new way in
 *  makes none until it is here. */
const METHOD_BY_PATH = new Map<string, SignInMethod>([
  // Only for a trusted device: otherwise the plugin takes it back at once.
  ["/sign-in/email", "password"],
  ["/two-factor/verify-totp", "password"],
  ["/two-factor/verify-backup-code", "password"],
  ["/passkey/verify-authentication", "passkey"],
])

/** One sign-in lasts this long at most, however often it is renewed (the
 *  owner, 2026-12-24). */
const LONGEST_MS = 30 * 24 * 60 * 60 * 1000

type SessionHooks = NonNullable<
  NonNullable<BetterAuthOptions["databaseHooks"]>["session"]
>

export const sessionRules = (secret: string): SessionHooks => ({
  update: {
    /** A renewal: a week more, but not past the longest. */
    async before(changes, ctx) {
      const signedInAt = ctx?.context.session?.session.createdAt
      const { expiresAt } = changes
      if (!signedInAt || !expiresAt) return
      const end = new Date(signedInAt.getTime() + LONGEST_MS)
      if (expiresAt > end) return { data: { ...changes, expiresAt: end } }
    },
  },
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
      const token = `${SESSION_MARK}${session.token}`
      return { data: { ...session, token, method } }
    },
    /** A browser has one: whoever signs in again leaves the last. */
    async after(_session, ctx) {
      if (!ctx) return
      const { authCookies, internalAdapter } = ctx.context
      const last = await ctx.getSignedCookie(
        authCookies.sessionToken.name,
        secret
      )
      if (last) await internalAdapter.deleteSession(last)
    },
  },
})
