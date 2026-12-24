import { tellNobody } from "#test/support/context.ts"
import { eq } from "drizzle-orm"
import { serializeSigned } from "hono/utils/cookie"
import type { PgliteDatabase } from "drizzle-orm/pglite"
import {
  beforeAll,
  beforeEach,
  describe,
  expect,
  onTestFinished,
  test,
  vi,
} from "vite-plus/test"
import { z } from "zod"
import { hasSessionCookie } from "#/modules/foundation"
import {
  passkeys,
  sessions,
  users,
  verifications,
} from "#/modules/foundation/schema.ts"
import { createAuthRoutes, type AskAuth } from "#/server/auth.ts"
import { authenticator, type How } from "#test/support/authenticator.ts"
import { asTableOwner } from "#test/support/database.ts"
import { captureLogs } from "#test/support/logs.ts"
import {
  ORIGIN,
  authSecret,
  openBrowser,
  useOwner,
  outbox,
} from "#test/support/sign-in.ts"

// DN-18: a passkey takes the place of the password and the code together, so
// it has to be as strict as both.
const owner = useOwner()
let db: PgliteDatabase
beforeAll(() => void ({ db } = owner))
beforeEach(async () => {
  await db.delete(passkeys)
})

const SESSION = "__Host-driftnet.session_token"
const CHALLENGE = "__Host-driftnet.passkey"
const ELSEWHERE = "https://elsewhere.example"

const Options = z.looseObject({ challenge: z.string() })

/** A browser on the app, on a device with a fingerprint reader. */
function phone(device = authenticator()) {
  const browser = openBrowser(db)
  const { send, post, typePassword, typeCode } = browser
  const get = (path: string) => send(path, { method: "GET" })
  const challenge = async (path: string) =>
    Options.parse(await (await get(path)).json())
  return {
    ...browser,
    get,
    device,
    signInByHand: async () => {
      // A code counts once: as if this one were new.
      await db.delete(verifications)
      await typePassword()
      await typeCode()
    },
    addPasskey: async (how?: How, more = {}) =>
      post("/passkey/verify-registration", {
        response: device.create(
          await challenge("/passkey/generate-register-options"),
          how
        ),
        ...more,
      }),
    usePasskey: async (how?: How) =>
      post("/passkey/verify-authentication", {
        response: device.get(
          await challenge("/passkey/generate-authenticate-options"),
          how
        ),
      }),
  }
}

/** One whose passkey is there already, signed out again. */
async function phoneWithPasskey() {
  const mine = phone()
  await mine.signInByHand()
  expect((await mine.addPasskey()).status).toBe(200)
  await mine.post("/sign-out")
  return mine
}

/** As if every sign-in so far was `minutes` ago. */
const age = (minutes: number) =>
  db
    .update(sessions)
    .set({ createdAt: new Date(Date.now() - minutes * 60_000) })

const codeOf = async (response: Response) => [
  response.status,
  z.object({ code: z.string() }).parse(await response.json()).code,
]

/** Nobody may ask the database from here on. */
async function withoutTheDatabase() {
  await asTableOwner(() => db.execute("alter table rate_limits rename to gone"))
  onTestFinished(() =>
    asTableOwner(() => db.execute("alter table gone rename to rate_limits"))
  )
}

describe("signing in with a passkey", () => {
  test("needs no password and no code", async () => {
    const { usePasskey } = await phoneWithPasskey()
    const logs = captureLogs()
    expect((await usePasskey()).status).toBe(200)
    expect(await db.select({ method: sessions.method }).from(sessions)).toEqual(
      [{ method: "passkey" }]
    )
    logs.expectLogged("foundation.sign-in.succeeded", {
      method: "passkey",
      with: "passkey",
    })
    // Again, and its count goes on.
    expect((await usePasskey()).status).toBe(200)
    expect(await db.select().from(passkeys)).toMatchObject([{ counter: 3 }])
  })

  test("asks for a finger or a PIN, not only for the device", async () => {
    const { get, usePasskey } = await phoneWithPasskey()
    const options = await get("/passkey/generate-authenticate-options")
    expect(await options.json()).toMatchObject({
      rpId: "app.example.com",
      userVerification: "required",
    })
    const logs = captureLogs()
    expect(await codeOf(await usePasskey({ verified: false }))).toEqual([
      400,
      "AUTHENTICATION_FAILED",
    ])
    expect(await db.$count(sessions)).toBe(0)
    logs.expectLogged("foundation.sign-in.failed", {
      method: "passkey",
      reason: "authentication-failed",
    })
  })

  test.each([
    ["made on another site", { origin: ELSEWHERE }],
    ["made for another site", { rpId: "elsewhere.example" }],
  ])("an answer %s is refused", async (_, how) => {
    captureLogs()
    const { usePasskey } = await phoneWithPasskey()
    expect((await usePasskey(how)).status).toBe(400)
    expect(await db.$count(sessions)).toBe(0)
  })

  test("another device's answer under its name is refused", async () => {
    captureLogs()
    const mine = await phoneWithPasskey()
    const thief = phone(authenticator(mine.device.credentialId))
    // The second time its count isn't behind either.
    await thief.usePasskey()
    expect(await codeOf(await thief.usePasskey())).toEqual([
      401,
      "AUTHENTICATION_FAILED",
    ])
    expect(await db.$count(sessions)).toBe(0)
  })

  test("an answer counts once", async () => {
    const { get, post, device, jar } = await phoneWithPasskey()
    const options = Options.parse(
      await (await get("/passkey/generate-authenticate-options")).json()
    )
    const kept = jar.get(CHALLENGE) ?? ""
    const response = device.get(options)
    const send = () => post("/passkey/verify-authentication", { response })
    expect((await send()).status).toBe(200)
    jar.set(CHALLENGE, kept)
    expect(await codeOf(await send())).toEqual([400, "CHALLENGE_NOT_FOUND"])
    expect(await db.$count(sessions)).toBe(1)
  })

  test("one the owner removed, or never had, is refused", async () => {
    const { usePasskey } = await phoneWithPasskey()
    await db.delete(passkeys)
    const logs = captureLogs()
    expect(await codeOf(await usePasskey())).toEqual([401, "PASSKEY_NOT_FOUND"])
    logs.expectLogged("foundation.sign-in.failed", {
      method: "passkey",
      reason: "passkey-not-found",
    })
  })

  test("an account without a second step stays closed to it too", async () => {
    const logs = captureLogs()
    const { usePasskey } = await phoneWithPasskey()
    await asTableOwner(() => db.update(users).set({ twoFactorEnabled: false }))
    expect((await usePasskey()).ok).toBe(false)
    expect(await db.$count(sessions)).toBe(0)
    logs.expectLogged("foundation.sign-in.refused", {
      reason: "no-second-step",
    })
  })

  test("on a browser that was signed in, the older sign-in ends", async () => {
    const { signInByHand, usePasskey } = await phoneWithPasskey()
    // Another device's stays.
    await phone().signInByHand()
    await signInByHand()
    await usePasskey()
    const left = await db.select({ method: sessions.method }).from(sessions)
    expect(left).toEqual([{ method: "password" }, { method: "passkey" }])
  })
})

describe("the challenge", () => {
  test("is kept in a cookie no script and no other site can use", async () => {
    const response = await phone().get("/passkey/generate-authenticate-options")
    const [cookie = ""] = response.headers.getSetCookie()
    expect(cookie).toMatch(new RegExp(`^${CHALLENGE}=`))
    for (const rule of ["HttpOnly", "Secure", "SameSite=Lax", "Path=/"])
      expect(cookie).toContain(rule)
    expect(cookie).toContain("Max-Age=300")
  })

  test("opens no page: anybody can get one, signed by us", async () => {
    const { get, jar } = phone()
    await get("/passkey/generate-authenticate-options")
    const asSession = (value: string) =>
      hasSessionCookie(
        new Request(ORIGIN, { headers: { cookie: `${SESSION}=${value}` } }),
        authSecret
      )
    expect(await asSession(jar.get(CHALLENGE) ?? "")).toBe(false)
    // Most of them are letters and digits only, like a session's token.
    const [, lookalike = ""] = (
      await serializeSigned("x", "a1".repeat(16), authSecret)
    ).split("=")
    expect(await asSession(lookalike)).toBe(false)
  })

  test.each([
    ["/two-factor/verify-totp", "__Host-driftnet.two_factor"],
    ["/two-factor/verify-backup-code", "__Host-driftnet.two_factor"],
    ["/passkey/delete-passkey", SESSION],
  ])("%s takes it for nothing else", async (path, name) => {
    const { get, post, jar } = phone()
    await get("/passkey/generate-authenticate-options")
    jar.set(name, jar.get(CHALLENGE) ?? "")
    await withoutTheDatabase()
    captureLogs()
    expect((await post(path, { code: "204816", id: "x" })).status).toBe(401)
  })

  test("nor is the password's own cookie one", async () => {
    const { typePassword, post, device, jar } = phone()
    await typePassword()
    jar.set(CHALLENGE, jar.get("__Host-driftnet.two_factor") ?? "")
    await withoutTheDatabase()
    captureLogs()
    const response = device.get({ challenge: "made-up" })
    expect(
      await codeOf(await post("/passkey/verify-authentication", { response }))
    ).toEqual([400, "CHALLENGE_NOT_FOUND"])
  })

  test("nobody answered goes with the next one", async () => {
    const { get } = phone()
    const ask = () => get("/passkey/generate-authenticate-options")
    await ask()
    await ask()
    // Both still count.
    expect(await db.$count(verifications)).toBe(2)
    await db.update(verifications).set({ expiresAt: new Date(Date.now() - 1) })
    expect((await ask()).status).toBe(200)
    expect(await db.$count(verifications)).toBe(1)
  })

  test("is given also when the old ones can't be cleared", async () => {
    const { get } = phone()
    await asTableOwner(() =>
      db.execute("revoke delete on verifications from app")
    )
    onTestFinished(() =>
      asTableOwner(() => db.execute("grant delete on verifications to app"))
    )
    const logs = captureLogs()
    expect((await get("/passkey/generate-authenticate-options")).status).toBe(
      200
    )
    logs.expectLogged("foundation.db.failed", {
      query: "foundation.auth.delete-many",
      code: "42501",
    })
  })

  test("without one, an answer is refused before the database is asked", async () => {
    const { post, device } = phone()
    await withoutTheDatabase()
    const logs = captureLogs()
    const response = device.get({ challenge: "made-up" })
    expect(
      await codeOf(await post("/passkey/verify-authentication", { response }))
    ).toEqual([400, "CHALLENGE_NOT_FOUND"])
    logs.expectLogged("foundation.sign-in.failed", {
      method: "passkey",
      reason: "challenge-not-found",
    })
  })

  test.each([
    ["an id no device makes", { id: "\u0000" }, {}],
    ["more than the page sends", {}, { createSession: true }],
  ])("with %s it is refused unread", async (_, odd, more) => {
    const { get, post, device } = await phoneWithPasskey()
    const options = Options.parse(
      await (await get("/passkey/generate-authenticate-options")).json()
    )
    captureLogs()
    const response = { ...device.get(options), ...odd }
    expect(
      await codeOf(
        await post("/passkey/verify-authentication", { response, ...more })
      )
    ).toEqual([400, "VALIDATION_ERROR"])
    expect(await db.$count(sessions)).toBe(0)
  })

  test("ten a minute, then RATE_LIMITED", async () => {
    const logs = captureLogs()
    const { get } = phone()
    const ask = async () =>
      (await get("/passkey/generate-authenticate-options")).status
    for (let n = 0; n < 10; n++) expect(await ask()).toBe(200)
    expect(await ask()).toBe(429)
    logs.expectLogged("foundation.sign-in.rate-limited")
  })
})

describe("adding a passkey", () => {
  test("keeps it, and says so", async () => {
    const { signInByHand, get, addPasskey, device } = phone()
    await signInByHand()
    const options = await get("/passkey/generate-register-options")
    expect(await options.json()).toMatchObject({
      rp: { id: "app.example.com", name: "Driftnet" },
      authenticatorSelection: {
        residentKey: "required",
        userVerification: "required",
      },
    })
    const logs = captureLogs()
    expect((await addPasskey()).status).toBe(200)
    expect(await db.select().from(passkeys)).toMatchObject([
      { credentialID: device.credentialId, transports: "internal,hybrid" },
    ])
    logs.expectLogged("foundation.passkey.registered")
    expect(outbox).toMatchObject([{ template: "passkey-added" }])
  })

  test("needs the owner, before the database is asked", async () => {
    const { get, post } = phone()
    await withoutTheDatabase()
    for (const response of [
      await get("/passkey/generate-register-options"),
      await get("/passkey/list-user-passkeys"),
      await post("/passkey/verify-registration", { response: {} }),
      await post("/passkey/update-passkey", { id: "x", name: "y" }),
      await post("/passkey/delete-passkey", { id: "x" }),
    ])
      expect(await codeOf(response)).toEqual([401, "UNAUTHORIZED"])
  })

  test("needs a sign-in of the last 15 minutes", async () => {
    const { signInByHand, get, addPasskey } = phone()
    await signInByHand()
    await age(14)
    expect((await get("/passkey/generate-register-options")).status).toBe(200)
    await age(15)
    const logs = captureLogs()
    expect(
      await codeOf(await get("/passkey/generate-register-options"))
    ).toEqual([403, "SESSION_NOT_FRESH"])
    logs.expectLogged("foundation.passkey.refused", {
      wanted: "registered",
      reason: "session-not-fresh",
    })
    // There is no challenge to answer.
    await expect(addPasskey()).rejects.toThrow("challenge")
    expect(await db.$count(passkeys)).toBe(0)
  })

  test.each([
    ["without a finger or a PIN", { verified: false }],
    ["on another site", { origin: ELSEWHERE }],
    ["for another site", { rpId: "elsewhere.example" }],
  ])("one made %s is refused", async (_, how) => {
    const { signInByHand, addPasskey } = phone()
    await signInByHand()
    const logs = captureLogs()
    expect((await addPasskey(how)).status).toBe(400)
    expect(await db.$count(passkeys)).toBe(0)
    logs.expectLogged("foundation.passkey.refused", {
      wanted: "registered",
      reason: "failed-to-verify-registration",
    })
  })

  test("never signs in by itself, however it is asked", async () => {
    const logs = captureLogs()
    const { signInByHand, addPasskey } = phone()
    await signInByHand()
    const response = await addPasskey({}, { createSession: true })
    expect(await codeOf(response)).toEqual([400, "VALIDATION_ERROR"])
    // Nor is one kept that the log knows nothing of.
    expect(await db.$count(passkeys)).toBe(0)
    expect(await db.$count(sessions)).toBe(1)
    logs.expectLogged("foundation.passkey.refused", {
      wanted: "registered",
      reason: "validation-error",
    })
  })
})

describe("the owner's passkeys", () => {
  async function signedInWithOne() {
    const mine = phone()
    await mine.signInByHand()
    await mine.addPasskey()
    const [passkey] = await db.select().from(passkeys)
    if (!passkey) throw new Error("no passkey")
    return { ...mine, id: passkey.id }
  }

  test("are listed with a name, and without what the page doesn't need", async () => {
    const { get, id, device } = await signedInWithOne()
    const list = async () =>
      (await get("/passkey/list-user-passkeys")).json() as Promise<object[]>
    expect(await list()).toEqual([
      {
        id,
        name: "Passkey",
        credentialId: device.credentialId,
        createdAt: expect.stringMatching(/^20\d\d-/),
      },
    ])
    // The app that keeps it, as its maker's id tells.
    const aaguid = "ea9b8d66-4d01-1d21-3ce4-b6b48cb575d4"
    await db.update(passkeys).set({ aaguid })
    expect(await list()).toMatchObject([{ name: "Google Password Manager" }])
    await db.update(passkeys).set({ name: "Phone" })
    expect(await list()).toMatchObject([{ name: "Phone" }])
  })

  test("come oldest first, and keep a session in use alive", async () => {
    const { get, device, jar } = await signedInWithOne()
    const second = phone()
    second.jar.set(SESSION, jar.get(SESSION) ?? "")
    await second.addPasskey()
    const list = () => get("/passkey/list-user-passkeys")
    const ids = async () =>
      z
        .array(z.object({ credentialId: z.string() }))
        .parse(await (await list()).json())
        .map(({ credentialId }) => credentialId)
    const { credentialId } = second.device
    expect(await ids()).toEqual([device.credentialId, credentialId])
    await db
      .update(passkeys)
      .set({ createdAt: new Date("2026-01-01") })
      .where(eq(passkeys.credentialID, credentialId))
    expect(await ids()).toEqual([credentialId, device.credentialId])

    expect((await list()).headers.getSetCookie()).toEqual([])
    const almostOver = new Date(Date.now() + 24 * 60 * 60_000)
    await db.update(sessions).set({ expiresAt: almostOver })
    const [cookie] = (await list()).headers.getSetCookie()
    expect(cookie).toMatch(new RegExp(`^${SESSION}=session-`))
  })

  test("too many changes: said once, not as a refusal too", async () => {
    const { post, id } = await signedInWithOne()
    const logs = captureLogs()
    const rename = async () =>
      (await post("/passkey/update-passkey", { id, name: "Phone" })).status
    for (let n = 0; n < 10; n++) expect(await rename()).toBe(200)
    expect(await rename()).toBe(429)
    logs.expectLogged("foundation.sign-in.rate-limited")
    expect(logs.lines.map(({ event }) => event)).not.toContain(
      "foundation.passkey.refused"
    )
  })

  test("can be renamed", async () => {
    const { post, id } = await signedInWithOne()
    await age(60)
    const logs = captureLogs()
    const name = "Phone"
    expect((await post("/passkey/update-passkey", { id, name })).status).toBe(
      200
    )
    expect(await db.select().from(passkeys)).toMatchObject([{ name }])
    logs.expectLogged("foundation.passkey.renamed")
  })

  test("can be removed after a recent sign-in", async () => {
    const { post, id } = await signedInWithOne()
    await age(15)
    const logs = captureLogs()
    expect(await codeOf(await post("/passkey/delete-passkey", { id }))).toEqual(
      [403, "SESSION_NOT_FRESH"]
    )
    expect(await db.$count(passkeys)).toBe(1)
    logs.expectLogged("foundation.passkey.refused", {
      wanted: "removed",
      reason: "session-not-fresh",
    })

    await age(14)
    expect((await post("/passkey/delete-passkey", { id })).status).toBe(200)
    expect(await db.$count(passkeys)).toBe(0)
    logs.expectLogged("foundation.passkey.removed")
    expect(outbox.at(-1)).toMatchObject({ template: "passkey-removed" })
  })

  test("the passkey itself makes a sign-in recent again", async () => {
    const { post, usePasskey, id } = await signedInWithOne()
    await age(60)
    await usePasskey()
    expect((await post("/passkey/delete-passkey", { id })).status).toBe(200)
  })
})

test.each([
  ["POST", "/passkey/generate-authenticate-options"],
  ["POST", "/passkey/generate-register-options"],
  ["POST", "/passkey/list-user-passkeys"],
  ["GET", "/passkey/verify-authentication"],
  ["GET", "/passkey/verify-registration"],
  ["GET", "/passkey/update-passkey"],
  ["GET", "/passkey/delete-passkey"],
])("%s %s isn't there", async (method, path) => {
  const response = await phone().send(path, {
    method,
    ...(method === "POST" && { body: "{}" }),
  })
  expect(response.status).toBe(404)
})

test("another site's page gets no challenge", async () => {
  const asked = vi.fn<AskAuth>()
  const response = await createAuthRoutes(asked, tellNobody).request(
    "/passkey/generate-authenticate-options",
    { headers: { "sec-fetch-site": "cross-site" } }
  )
  expect(response.status).toBe(403)
  expect(asked).not.toHaveBeenCalled()
})
