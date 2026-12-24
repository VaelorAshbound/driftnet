// How often one address may ask (DN-17). Better Auth counts, in the database.
import type { BetterAuthOptions } from "better-auth"

const FIVE_A_MINUTE = { window: 60, max: 5 }
/** Nothing to guess here, but each challenge is a row in the database. */
const TEN_A_MINUTE = { window: 60, max: 10 }

export const rateLimits = {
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
} satisfies BetterAuthOptions["rateLimit"]
