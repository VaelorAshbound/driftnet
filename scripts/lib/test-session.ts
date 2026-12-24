// The made-up owner of the end-to-end tests and Lighthouse, signed in from
// the start (ADR 0007): a session in the tests' own database, and its cookie
// as Better Auth signs it. Only signing in itself is tested through the
// screen. The app knows nothing of this.
import { createHmac, randomBytes } from "node:crypto"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname } from "node:path"
import { SESSION_MARK } from "../../src/modules/foundation/auth/cookie.ts"
import { sessions, users } from "../../src/modules/foundation/schema.ts"
import type { Database } from "./owner.ts"

export type TestSession = {
  /** The app's BETTER_AUTH_SECRET, which signs the cookie. */
  authSecret: string
  token: string
}

const WEEK = 7 * 24 * 60 * 60 * 1000

export const newTestSession = (): TestSession => ({
  authSecret: randomBytes(32).toString("base64url"),
  // Like the app's own (auth/cookie.ts).
  token: `${SESSION_MARK}${randomBytes(16).toString("hex")}`,
})

/** Puts it in the database, for the owner who is there. */
export async function addSession(db: Database, { token }: TestSession) {
  const [owner] = await db.select({ id: users.id }).from(users)
  if (!owner) throw new Error("no owner to sign in")
  await db.insert(sessions).values({
    token,
    userId: owner.id,
    method: "password",
    expiresAt: new Date(Date.now() + WEEK),
  })
}

/** On http, so without the prefix of a secure one. */
export function sessionCookie({ authSecret, token }: TestSession) {
  const signature = createHmac("sha256", authSecret)
    .update(token)
    .digest("base64")
  return {
    name: "driftnet.session_token",
    value: encodeURIComponent(`${token}.${signature}`),
  }
}

/** What a Playwright browser starts with (its `storageState`). */
export const browserState = (session: TestSession) => ({
  cookies: [
    {
      ...sessionCookie(session),
      domain: "localhost",
      path: "/",
      expires: -1,
      httpOnly: true,
      secure: false,
      sameSite: "Lax" as const,
    },
  ],
  origins: [],
})

/** A new one, left at `path` for a server that is started later. */
export function writeTestSession(path: string): TestSession {
  const session = newTestSession()
  mkdirSync(dirname(path), { recursive: true })
  writeFileSync(path, JSON.stringify(session), { mode: 0o600 })
  return session
}

export const readTestSession = (path: string) =>
  JSON.parse(readFileSync(path, "utf8")) as TestSession
