// The rows of links, codes and challenges that wait to be used (DN-17).
import type { BetterAuthOptions } from "better-auth"
import { log } from "../log.ts"
import type { AuthQueries } from "./adapter.ts"
import { linkIsTooMany } from "./password.ts"

type VerificationHooks = NonNullable<
  NonNullable<BetterAuthOptions["databaseHooks"]>["verification"]
>

export const verificationRules = (db: AuthQueries): VerificationHooks => ({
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
          where: [{ field: "expiresAt", operator: "lt", value: new Date() }],
        })
        .catch(() => undefined)
    },
  },
})
