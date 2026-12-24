// Mails to the owner about the account (DN-19).
import { eq } from "void/db"
import { timedQuery } from "../db.ts"
import { MAILS, type Notice } from "../mail/messages.ts"
import type { Mailer } from "../mail/send.ts"
import { users } from "../schema.ts"
import type { AuthQueries } from "./adapter.ts"

export async function emailOf(db: AuthQueries, ownerId: string) {
  const [row] = await timedQuery("foundation.mail.find-address", () =>
    db.select({ email: users.email }).from(users).where(eq(users.id, ownerId))
  )
  if (!row) throw new Error("there is no such owner")
  return row.email
}

/** Something happened that a thief could have done. What it was about is
 *  done: this never fails, and only its question to the database is waited
 *  for. */
export async function tellOwner(
  db: AuthQueries,
  mailer: Mailer,
  notice: Notice
): Promise<void> {
  const rows = await timedQuery("foundation.mail.find-address", () =>
    db.select({ email: users.email }).from(users)
  ).catch(() => [])
  for (const { email } of rows)
    mailer.later(mailer.send(email, MAILS[notice]()))
}
