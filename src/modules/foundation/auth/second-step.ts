// The second step of signing in, where Better Auth alone isn't strict enough
// (DN-17): one try at a time, and each code counts once.
import { and, eq, gt, sql } from "void/db"
import { timedQuery } from "../db.ts"
import { log } from "../log.ts"
import { twoFactors, verifications } from "../schema.ts"
import type { AuthDatabase, AuthQueries } from "./adapter.ts"

/** A code is good for a minute and a half at most: its own thirty seconds,
 *  and the ones before and after. */
const REMEMBERED_MS = 2 * 60_000
const USED = "used"

/** 429, with the seconds as Better Auth's own rate limit gives them. */
export const tooMany = (seconds: number) =>
  new Response(null, {
    status: 429,
    headers: { "x-retry-after": String(seconds) },
  })

/**
 * Better Auth locks the step after ten wrong codes, but reads whether it is
 * locked before it looks at the code: forty sent at the same moment would all
 * be looked at. So there is one at a time, whoever asks: Driftnet has one
 * owner. The rest is refused unread and doesn't wait, or each would hold a
 * connection. Nothing when it was refused. A new password takes its
 * turn among them: it ends the tries that wait for a code.
 */
export function oneAtATime<T>(
  db: AuthDatabase,
  work: (tx: AuthQueries) => Promise<T>
): Promise<T | undefined> {
  return db.transaction(async (tx) => {
    // Until the transaction ends, so what a try changed counts for the next.
    // Postgres ends it when we went away halfway, or nobody would get in.
    const limit = sql`set_config('idle_in_transaction_session_timeout', '10s', true)`
    const free = sql<boolean>`pg_try_advisory_xact_lock(hashtextextended('foundation.sign-in.second-step', 0))`
    const [lock] = await timedQuery("foundation.auth.lock-second-step", () =>
      tx.select({ free, limit }).from(sql`(values (1)) as one`)
    )
    return lock?.free ? work(tx) : undefined
  })
}

/** The code an authenticator app showed, if there is one. */
async function codeIn(request: Request): Promise<string> {
  const body: unknown = await request
    .clone()
    .json()
    .catch(() => null)
  const { code } = { ...(body as { code?: unknown } | null) }
  return typeof code === "string" && /^\d{6}$/.test(code) ? code : ""
}

/** RFC 6238 §5.2: a code that let someone in lets nobody else in. It is no
 *  secret any more, so it is kept as it is. */
async function onlyOnce(
  db: AuthQueries,
  code: string,
  answer: () => Promise<Response>
): Promise<Response> {
  const identifier = `totp-${code}`
  const now = Date.now()
  const used = await timedQuery("foundation.auth.find-used-code", () =>
    db
      .select({ id: verifications.id })
      .from(verifications)
      .where(
        and(
          eq(verifications.identifier, identifier),
          gt(verifications.expiresAt, new Date(now))
        )
      )
  )
  if (used.length > 0) {
    log.warn("foundation.sign-in.code-reused")
    return Response.json(
      { code: "INVALID_CODE", message: "Invalid code" },
      { status: 401 }
    )
  }
  const response = await answer()
  if (response.ok)
    await timedQuery("foundation.auth.keep-used-code", () =>
      db.insert(verifications).values({
        identifier,
        value: USED,
        expiresAt: new Date(now + REMEMBERED_MS),
      })
    )
  return response
}

/** How long the lock still lasts: Better Auth only says that there is one. */
async function lockedFor(db: AuthQueries): Promise<number> {
  const [row] = await timedQuery("foundation.auth.find-lock", () =>
    db.select({ until: twoFactors.lockedUntil }).from(twoFactors)
  )
  const left = Number(row?.until ?? 0) - Date.now()
  return Math.max(1, Math.ceil(left / 1000))
}

/** One try at the second step; `ask` is Better Auth on that database. */
export async function secondStep(
  db: AuthDatabase,
  request: Request,
  ask: (db: AuthQueries) => Promise<Response>
): Promise<Response> {
  const isApp = new URL(request.url).pathname.endsWith("/verify-totp")
  const code = isApp ? await codeIn(request) : ""
  const response = await oneAtATime(db, async (tx) => {
    const answer = await (code ? onlyOnce(tx, code, () => ask(tx)) : ask(tx))
    return answer.status === 429 && !answer.headers.has("x-retry-after")
      ? tooMany(await lockedFor(tx))
      : answer
  })
  return response ?? tooMany(1)
}
