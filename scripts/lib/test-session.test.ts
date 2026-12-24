import { mkdtempSync, statSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { PgliteDatabase } from "drizzle-orm/pglite"
import { beforeEach, expect, test } from "vite-plus/test"
import { hasSessionCookie, readSession } from "#/modules/foundation"
import { actAsApp, freshDatabase } from "#test/support/database.ts"
import { captureLogs } from "#test/support/logs.ts"
import { createOwner, newTotpSecret } from "./owner.ts"
import {
  addSession,
  browserState,
  newTestSession,
  readTestSession,
  sessionCookie,
  writeTestSession,
} from "./test-session.ts"

const ORIGIN = "http://localhost:4318"
const mine = newTestSession()

let db: PgliteDatabase
beforeEach(async () => {
  captureLogs()
  db = await freshDatabase()
  await createOwner(db, {
    email: "owner@example.com",
    password: "correct horse battery",
    totpSecret: newTotpSecret(),
    authSecret: mine.authSecret,
  })
})

/** Who our own server says it is. */
const ask = (cookie: string) =>
  readSession(
    { db, secret: mine.authSecret },
    new Request(ORIGIN, { headers: { cookie } })
  )

test("the app takes its cookie for the owner's, and leaves it as it is", async () => {
  await addSession(db, mine)
  await actAsApp()
  const { name, value } = sessionCookie(mine)
  const { session, cookies } = await ask(`${name}=${value}`)
  expect(session).toMatchObject({ method: "password" })
  // Not due for renewal, or the first test to use it would change it.
  expect(cookies).toEqual([])
  const other = sessionCookie({ ...mine, authSecret: "another app's secret" })
  expect((await ask(`${name}=${other.value}`)).session).toBeUndefined()
})

test("the pages open on it", async () => {
  const { name, value } = sessionCookie(mine)
  const request = new Request(ORIGIN, {
    headers: { cookie: `${name}=${value}` },
  })
  expect(await hasSessionCookie(request, mine.authSecret)).toBe(true)
})

test("without an owner there is nobody to sign in", async () => {
  await expect(addSession(await freshDatabase(), mine)).rejects.toThrow(
    "no owner"
  )
})

test("a browser starts with it, on this machine only", () => {
  expect(browserState(mine)).toEqual({
    cookies: [
      {
        ...sessionCookie(mine),
        domain: "localhost",
        path: "/",
        expires: -1,
        httpOnly: true,
        secure: false,
        sameSite: "Lax",
      },
    ],
    origins: [],
  })
})

test("written for the server to read, and for nobody else", () => {
  const path = join(mkdtempSync(join(tmpdir(), "driftnet-")), "a", "keys.json")
  const written = writeTestSession(path)
  expect(readTestSession(path)).toEqual(written)
  expect(statSync(path).mode & 0o777).toBe(0o600)
  expect(writeTestSession(path)).not.toEqual(written)
})
