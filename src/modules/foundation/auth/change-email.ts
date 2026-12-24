// Another email (DN-19, ADR 0010): a link to the address of now, then one to
// the new address, and only then it changes. Each is a row in
// `verifications`, so it works once and can be taken back: Better Auth's own
// are signed tokens that nothing can end.
import { and, eq, gt, inArray, like } from "void/db"
import { hex } from "#/lib/hex.ts"
import { sharedError } from "../api/errors.ts"
import type { Account, EmailLinkResult, OwnerSession } from "../contract.ts"
import { timedQuery } from "../db.ts"
import { log } from "../log.ts"
import { MAILS } from "../mail/messages.ts"
import type { Mailer } from "../mail/send.ts"
import { users, verifications } from "../schema.ts"
import type { AuthDatabase, AuthQueries } from "./adapter.ts"
import { countHourly, startOver } from "./hourly.ts"
import { CHANGE_EMAIL, endWaiting, markOf } from "./links.ts"
import { emailOf } from "./notice.ts"

const FROM_OLD = `${CHANGE_EMAIL}old-`
const FROM_NEW = `${CHANGE_EMAIL}new-`
const LINK_MS = 60 * 60_000

type Post = { db: AuthDatabase; mailer: Mailer; origin: string }

const isAny = like(verifications.identifier, `${CHANGE_EMAIL}%`)
const alive = () => gt(verifications.expiresAt, new Date())

const forget = (db: AuthQueries) =>
  timedQuery("foundation.email.forget-links", () =>
    db
      .delete(verifications)
      .where(isAny)
      .returning({ expiresAt: verifications.expiresAt })
  )

type Link = { identifier: string; value: string; expiresAt: Date }
/** One at a time: a new link ends the last. In a transaction. */
async function keepOnly(tx: AuthQueries, link: Link) {
  await forget(tx)
  await timedQuery("foundation.email.keep-link", () =>
    tx.insert(verifications).values(link)
  )
}

/** Its mail didn't go out: `before` takes its place again, if there was one.
 *  Not when it was taken back meanwhile: a mail may take twenty seconds. */
const takeBack = (db: AuthDatabase, link: Link, before?: Link) =>
  db.transaction(async (tx) => {
    const gone = await timedQuery("foundation.email.take-back", () =>
      tx
        .delete(verifications)
        .where(eq(verifications.identifier, link.identifier))
        .returning({ id: verifications.id })
    )
    if (gone.length > 0 && before) await keepOnly(tx, before)
  })

/** Each is a mail, and a thief who used up the day's could go on unheard.
 *  Neither Cancel nor a newer change sets the count back. */
const ASKS_AN_HOUR = 5
async function countAsk(db: AuthQueries) {
  const retryAfterSeconds = await countHourly(db, "email-change", ASKS_AN_HOUR)
  if (retryAfterSeconds > 0)
    throw sharedError("RATE_LIMITED", { data: { retryAfterSeconds } })
}

async function newLink(from: string, newEmail: string, origin: string) {
  const token = hex(crypto.getRandomValues(new Uint8Array(32)))
  const row: Link = {
    identifier: `${from}${await markOf(token)}`,
    value: newEmail,
    expiresAt: new Date(Date.now() + LINK_MS),
  }
  return { row, link: `${origin}/confirm-email#${token}` }
}

/** The change that is under way. */
export async function pendingChange(
  db: AuthQueries
): Promise<Account["emailChange"]> {
  const [row] = await timedQuery("foundation.email.find-pending", () =>
    db.select().from(verifications).where(and(isAny, alive()))
  )
  if (!row) return null
  const waitsFor = row.identifier.startsWith(FROM_OLD) ? "old" : "new"
  return { newEmail: row.value, waitsFor }
}

export async function askToChangeEmail(
  { db, mailer, origin }: Post,
  owner: OwnerSession,
  newEmail: string
): Promise<{ sent: true }> {
  const email = await emailOf(db, owner.ownerId)
  if (newEmail === email)
    throw sharedError("VALIDATION_FAILED", {
      data: {
        issues: [{ path: ["newEmail"], message: "That's your email already." }],
      },
    })
  await countAsk(db)
  const { row, link } = await newLink(FROM_OLD, newEmail, origin)
  await db.transaction((tx) => keepOnly(tx, row))
  if (!(await mailer.send(email, MAILS.approveEmail({ link, newEmail })))) {
    await takeBack(db, row)
    throw sharedError("UPSTREAM_FAILED")
  }
  log.info("foundation.email.change-asked")
  return { sent: true }
}

export async function cancelEmailChange(db: AuthDatabase) {
  const cancelled = (await forget(db)).length > 0
  if (cancelled) log.info("foundation.email.change-cancelled")
  return { cancelled }
}

/** The new address has said yes: it is the owner's from now on. */
async function change(tx: AuthQueries, newEmail: string): Promise<string> {
  const [before] = await timedQuery("foundation.email.find-owner", () =>
    tx.select({ id: users.id, email: users.email }).from(users)
  )
  if (!before) throw new Error("there is no owner")
  await timedQuery("foundation.email.change", () =>
    tx.update(users).set({ email: newEmail }).where(eq(users.id, before.id))
  )
  // A link to a new password may still wait in the old inbox.
  await endWaiting(tx)
  // The new inbox had none of the hour's.
  await startOver(tx, "reset-link")
  return before.email
}

/** Whoever has the link has read that inbox: no sign-in needed. */
export async function followEmailLink(
  { db, mailer, origin }: Post,
  token: string
): Promise<EmailLinkResult> {
  const mark = await markOf(token)
  const used = await db.transaction(async (tx) => {
    const [row] = await timedQuery("foundation.email.use-link", () =>
      tx
        .delete(verifications)
        .where(
          and(
            inArray(verifications.identifier, [
              `${FROM_OLD}${mark}`,
              `${FROM_NEW}${mark}`,
            ]),
            alive()
          )
        )
        .returning()
    )
    if (!row) return undefined
    if (row.identifier.startsWith(FROM_NEW))
      return { row, oldEmail: await change(tx, row.value) }
    const next = await newLink(FROM_NEW, row.value, origin)
    await keepOnly(tx, next.row)
    return { row, next }
  })
  if (!used) {
    log.warn("foundation.email.link-refused")
    return { result: "expired" }
  }
  const { row, next, oldEmail } = used
  if (!next) {
    log.info("foundation.email.changed")
    mailer.later(mailer.send(oldEmail, MAILS.emailChanged()))
    return { result: "changed" }
  }
  const { link } = next
  if (!(await mailer.send(row.value, MAILS.confirmEmail({ link })))) {
    await takeBack(db, next.row, row)
    throw sharedError("UPSTREAM_FAILED")
  }
  log.info("foundation.email.change-approved")
  return { result: "sent-to-new" }
}
