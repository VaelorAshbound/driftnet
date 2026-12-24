// What waits in `verifications` for the owner to go on (DN-19), by how its
// identifier starts, and ending it.
import { eq, like, or } from "void/db"
import { hex } from "#/lib/hex.ts"
import { timedQuery } from "../db.ts"
import { verifications } from "../schema.ts"
import type { AuthQueries } from "./adapter.ts"

const RESET_LINK = "reset-link-"
/** Better Auth's: the password was right, and a code comes next. */
const HALF_SIGN_IN = "2fa-"
export const CHANGE_EMAIL = "change-email-"

/** What is kept of a link's token: enough to know it again. */
export async function markOf(token: string): Promise<string> {
  const bytes = new TextEncoder().encode(token)
  return hex(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)))
}

/** What a reset link is kept under. Better Auth's name for one begins with
 *  "reset-password:", and the token follows. */
export const resetLinkMark = async (name: string) =>
  `${RESET_LINK}${await markOf(name)}`

/** Whether a link with this token waits. One plain question: what is made up
 *  goes no further. */
export async function isResetLink(db: AuthQueries, token: string) {
  const mark = await resetLinkMark(`reset-password:${token}`)
  const rows = await timedQuery("foundation.auth.find-link", () =>
    db
      .select({ id: verifications.id })
      .from(verifications)
      .where(eq(verifications.identifier, mark))
  )
  return rows.length > 0
}

/** The password or the email is another now: nothing that began before it
 *  may go on. A device's trust stays: it opens nothing without them. */
export const endWaiting = (tx: AuthQueries) =>
  timedQuery("foundation.auth.end-waiting", () =>
    tx
      .delete(verifications)
      .where(
        or(
          ...[RESET_LINK, HALF_SIGN_IN, CHANGE_EMAIL].map((start) =>
            like(verifications.identifier, `${start}%`)
          )
        )
      )
  )
