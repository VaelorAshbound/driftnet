import { eq, like } from "drizzle-orm"
import type { PgliteDatabase } from "drizzle-orm/pglite"
import { beforeAll, describe, expect, test } from "vite-plus/test"
import { z } from "zod"
import { newId } from "#/lib/ids.ts"
import { sessions, verifications } from "#/modules/foundation/schema.ts"
import { captureLogs } from "#test/support/logs.ts"
import { openBrowser, rightCode, useOwner } from "#test/support/sign-in.ts"

// DN-19: the owner's signed-in devices, seen and ended from any of them.
const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE

const owner = useOwner()
let db: PgliteDatabase
beforeAll(() => void ({ db } = owner))

const Rows = z.object({
  json: z.array(
    z.strictObject({
      sessionId: z.uuid(),
      device: z.string(),
      lastSeenAt: z.iso.datetime(),
      isCurrent: z.boolean(),
    })
  ),
})

/** A browser of the owner's, signed in. */
async function device(userAgent = "Firefox/145.0", trustDevice = false) {
  const browser = openBrowser(db)
  const call = (name: string, input?: object) =>
    browser.send(
      `/foundation/session/${name}`,
      { body: JSON.stringify({ json: input }) },
      "/api/rpc"
    )
  await browser.typePassword()
  // Each code counts once, whoever types it.
  await db.delete(verifications).where(like(verifications.identifier, "totp-%"))
  await browser.send("/two-factor/verify-totp", {
    headers: { "user-agent": userAgent },
    body: JSON.stringify({ code: rightCode(), trustDevice }),
  })
  return {
    ...browser,
    call,
    list: async () => Rows.parse(await (await call("list")).json()).json,
    id: async () =>
      z
        .object({ json: z.object({ sessionId: z.uuid() }) })
        .parse(await (await call("current")).json()).json.sessionId,
  }
}

const trusted = () =>
  db.$count(verifications, like(verifications.identifier, "trust-device-%"))
const answer = async (response: Response) => ({
  status: response.status,
  body: (await response.json()) as unknown,
})
/** As if the owner had signed in that long ago. */
const signedInAgo = (sessionId: string, ms: number) =>
  db
    .update(sessions)
    .set({ createdAt: new Date(Date.now() - ms) })
    .where(eq(sessions.id, sessionId))

describe("session.list", () => {
  test("this device first, then the others, last seen first", async () => {
    const old = await device("Mozilla/5.0 (Windows NT 10.0) Firefox/145.0")
    const phone = await device("Mozilla/5.0 (Linux; Android 10) Chrome/143.0")
    const laptop = await device("Mozilla/5.0 (X11; Linux x86_64) Firefox/145.0")
    const seenDaysAgo = async (id: string, days: number) =>
      db
        .update(sessions)
        .set({ updatedAt: new Date(Date.now() - days * DAY) })
        .where(eq(sessions.id, id))
    await seenDaysAgo(await old.id(), 1)
    await seenDaysAgo(await laptop.id(), 2)
    expect(await laptop.list()).toEqual([
      expect.objectContaining({ device: "Firefox on Linux", isCurrent: true }),
      expect.objectContaining({
        device: "Chrome on Android",
        isCurrent: false,
        sessionId: await phone.id(),
      }),
      expect.objectContaining({ device: "Firefox on Windows" }),
    ])
  })

  test("not one that ran out", async () => {
    const [gone, here] = [await device(), await device()]
    await db
      .update(sessions)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(sessions.id, await gone.id()))
    expect(await here.list()).toHaveLength(1)
  })
})

describe("session.revoke", () => {
  test("signs the other device out at once, and no device is trusted", async () => {
    const lost = await device("Mozilla/5.0 (Linux; Android 10) Chrome/1", true)
    const here = await device()
    expect(await trusted()).toBe(1)
    const sessionId = await lost.id()
    const logs = captureLogs()
    expect(await answer(await here.call("revoke", { sessionId }))).toEqual({
      status: 200,
      body: { json: { revoked: true } },
    })
    logs.expectLogged("foundation.session.revoked", { which: "one", count: 1 })
    expect((await lost.call("current")).status).toBe(401)
    expect((await here.call("current")).status).toBe(200)
    // The password alone isn't enough there any more.
    expect(await trusted()).toBe(0)
    expect(await (await lost.typePassword()).json()).toMatchObject({
      twoFactorRedirect: true,
    })
  })

  test("one that is gone already: false, and nothing else changes", async () => {
    const here = await device("Firefox/145.0", true)
    const logs = captureLogs()
    const response = await here.call("revoke", { sessionId: newId() })
    expect(await response.json()).toEqual({ json: { revoked: false } })
    expect(await trusted()).toBe(1)
    expect(await db.$count(sessions)).toBe(1)
    expect(logs.lines.map(({ event }) => event)).not.toContain(
      "foundation.session.revoked"
    )
  })

  test("a stranger can't", async () => {
    const here = await device()
    const sessionId = await here.id()
    const stranger = openBrowser(db)
    const response = await stranger.send(
      "/foundation/session/revoke",
      { body: JSON.stringify({ json: { sessionId } }) },
      "/api/rpc"
    )
    expect(response.status).toBe(401)
    expect(await db.$count(sessions)).toBe(1)
  })
})

describe("session.revokeOthers", () => {
  test("only this device stays signed in, and none is trusted", async () => {
    const [phone, tablet] = [await device("Firefox/1", true), await device()]
    const here = await device()
    const logs = captureLogs()
    expect(await answer(await here.call("revokeOthers"))).toEqual({
      status: 200,
      body: { json: { revoked: 2 } },
    })
    logs.expectLogged("foundation.session.revoked", {
      which: "others",
      count: 2,
    })
    expect((await phone.call("current")).status).toBe(401)
    expect((await tablet.call("current")).status).toBe(401)
    expect(await here.list()).toHaveLength(1)
    expect(await trusted()).toBe(0)
  })

  test("asks for a new sign-in after 15 minutes", async () => {
    const [phone, here] = [await device(), await device()]
    await signedInAgo(await here.id(), 14 * MINUTE)
    expect((await here.call("revokeOthers")).status).toBe(200)
    await signedInAgo(await here.id(), 16 * MINUTE)
    const again = await device()
    expect(await answer(await here.call("revokeOthers"))).toEqual({
      status: 403,
      body: {
        json: expect.objectContaining({ code: "SESSION_NOT_FRESH" }),
      },
    })
    expect((await again.call("current")).status).toBe(200)
    expect((await phone.call("current")).status).toBe(401)
  })
})

describe("a sign-in ends after 30 days, however often it is used", () => {
  const renewedAt = async (days: number) => {
    const here = await device()
    const sessionId = await here.id()
    await signedInAgo(sessionId, days * DAY)
    await db
      .update(sessions)
      .set({ expiresAt: new Date(Date.now() + DAY) })
      .where(eq(sessions.id, sessionId))
    const response = await here.call("current")
    const [session] = await db.select().from(sessions)
    const left = Number(session?.expiresAt) - Date.now()
    return { status: response.status, left: left / DAY }
  }

  test("before that, a week more each time", async () => {
    const { left } = await renewedAt(20)
    expect(left).toBeCloseTo(7, 1)
  })

  test("near its end, only what is left", async () => {
    const { status, left } = await renewedAt(28)
    expect(status).toBe(200)
    expect(left).toBeCloseTo(2, 1)
  })

  test("then it is over", async () => {
    const { left } = await renewedAt(31)
    expect(left).toBeLessThan(0)
  })
})
