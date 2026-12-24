// A forgotten password and a new one (DN-19). Better Auth checks and saves
// them; how many links an hour, and what a new password ends, is ours.
import { MAILS } from "../mail/messages.ts"
import type { Mailer } from "../mail/send.ts"
import type { AuthDatabase, AuthQueries } from "./adapter.ts"
import { countHourly, giveBack, startOver } from "./hourly.ts"
import { endWaiting } from "./links.ts"
import { oneAtATime, tooMany } from "./second-step.ts"

/** A stranger who knows the address can't fill the owner's inbox, or use up
 *  the day's mails. */
const LINKS_AN_HOUR = 3

/** The token goes behind the #: no server, log or referrer sees that. */
export const mailResetLink =
  (db: AuthQueries, mailer: Mailer, origin: string) =>
  async ({ user, token }: { user: { email: string }; token: string }) => {
    const link = `${origin}/reset-password#${token}`
    if (!(await mailer.send(user.email, MAILS.resetPassword({ link }))))
      await giveBack(db, "reset-link", LINKS_AN_HOUR)
  }

/** Counted only once it is sure that it would go to the owner: a stranger's
 *  own address uses none of them up. */
export const linkIsTooMany = async (db: AuthQueries) =>
  (await countHourly(db, "reset-link", LINKS_AN_HOUR)) > 0

/** Takes back everything the transaction did, and still gives the answer. */
class Undone extends Error {
  readonly answer: Response
  constructor(answer: Response) {
    super("undone")
    this.answer = answer
  }
}

/** `ask` saves a new password; then `andThen`, and all of it or nothing. A
 *  no (400) is kept: with it goes the count of the tries. */
export async function withNewPassword(
  db: AuthDatabase,
  ask: (tx: AuthQueries) => Promise<Response>,
  andThen: (tx: AuthQueries) => Promise<unknown>
): Promise<Response> {
  const work = async (tx: AuthQueries) => {
    const response = await ask(tx)
    if (response.status >= 500) throw new Undone(response)
    if (response.ok) {
      await endWaiting(tx)
      await startOver(tx, "reset-link")
      await andThen(tx)
    }
    return response
  }
  try {
    return (await oneAtATime(db, work)) ?? tooMany(1)
  } catch (error) {
    if (error instanceof Undone) return error.answer
    throw error
  }
}
