import type { PgliteDatabase } from "drizzle-orm/pglite"
import { serializeSigned } from "hono/utils/cookie"
import {
  beforeAll,
  describe,
  expect,
  onTestFinished,
  test,
} from "vite-plus/test"
import { z } from "zod"
import { hasSessionCookie, readSession } from "#/modules/foundation"
import { sessions, users } from "#/modules/foundation/schema.ts"
import { actAsApp, asTableOwner } from "#test/support/database.ts"
import { captureLogs } from "#test/support/logs.ts"
import {
  ORIGIN,
  authSecret,
  openBrowser,
  useOwner,
} from "#test/support/sign-in.ts"

const DAY = 24 * 60 * 60 * 1000
const COOKIE = "__Host-driftnet.session_token"

const owner = useOwner()
let db: PgliteDatabase
beforeAll(() => void ({ db } = owner))

/** A browser that asks the API who is signed in. */
function visitor() {
  const browser = openBrowser(db)
  return {
    ...browser,
    ask: () =>
      browser.send("/foundation/session/current", { body: "{}" }, "/api/rpc"),
    signIn: async () => {
      await browser.typePassword()
      await browser.typeCode()
    },
  }
}

const seen = async (response: Response) => ({
  status: response.status,
  body: await response.json(),
})
const SIGN_IN_FIRST = {
  status: 401,
  body: {
    json: {
      defined: true,
      code: "UNAUTHORIZED",
      status: 401,
      message: "Sign in first.",
    },
  },
}

const Answer = z.object({ json: z.object({ expiresAt: z.string() }) })

describe("session.current", () => {
  test("says who is signed in, how, and until when", async () => {
    const { ask, signIn } = visitor()
    await signIn()
    const response = await ask()
    expect(response.status).toBe(200)

    const [session] = await db.select().from(sessions)
    const [user] = await db.select().from(users)
    const body: unknown = await response.json()
    expect(body).toMatchObject({
      json: {
        ownerId: user?.id,
        sessionId: session?.id,
        method: "password",
        expiresAt: session?.expiresAt.toISOString(),
      },
    })
    // Nothing else about the session or the account: not its token.
    expect(
      Object.keys(z.object({ json: z.object({}).loose() }).parse(body).json)
    ).toHaveLength(4)
    const left = Date.parse(Answer.parse(body).json.expiresAt) - Date.now()
    expect(left / DAY).toBeCloseTo(7, 1)
  })

  test("without a cookie: 401, and the database isn't asked", async () => {
    const logs = captureLogs()
    await db.execute("reset role")
    await db.execute("alter table sessions rename to gone")
    onTestFinished(async () => {
      await db.execute("alter table gone rename to sessions")
      await actAsApp()
    })
    expect(await seen(await visitor().ask())).toEqual(SIGN_IN_FIRST)
    logs.expectLogged("foundation.rpc.failed", {
      level: "warn",
      code: "UNAUTHORIZED",
      procedure: "foundation.session.current",
    })
  })

  // Anybody gets one for a passkey's challenge (DN-18), good for ever.
  test("with something else we signed: 401, and no query either", async () => {
    const logs = captureLogs()
    await asTableOwner(() => db.execute("alter table sessions rename to gone"))
    onTestFinished(() =>
      asTableOwner(() => db.execute("alter table gone rename to sessions"))
    )
    const { ask, jar } = visitor()
    const cookie = await serializeSigned("x", "a1".repeat(16), authSecret)
    jar.set(COOKIE, cookie.replace("x=", ""))
    expect(await seen(await ask())).toEqual(SIGN_IN_FIRST)
    expect(logs.lines.map(({ event }) => event)).toEqual([
      "foundation.rpc.failed",
    ])
  })

  test("after the password alone: 401", async () => {
    const { ask, typePassword } = visitor()
    await typePassword()
    expect(await seen(await ask())).toEqual(SIGN_IN_FIRST)
  })

  test("with a cookie someone changed: 401", async () => {
    const { ask, signIn, jar } = visitor()
    await signIn()
    jar.set(COOKIE, `x${jar.get(COOKIE)}`)
    expect(await seen(await ask())).toEqual(SIGN_IN_FIRST)
  })

  test("signed out from elsewhere: 401 at once, and the cookie goes", async () => {
    const { ask, signIn, jar } = visitor()
    await signIn()
    await db.delete(sessions)
    expect(await seen(await ask())).toEqual(SIGN_IN_FIRST)
    expect([...jar.keys()]).not.toContain(COOKIE)
  })

  test("past its end: 401, and the row goes too", async () => {
    const { ask, signIn } = visitor()
    await signIn()
    await db.update(sessions).set({ expiresAt: new Date(Date.now() - 1000) })
    expect(await seen(await ask())).toEqual(SIGN_IN_FIRST)
    expect(await db.$count(sessions)).toBe(0)
  })
})

describe("a session in use", () => {
  /** As if its last renewal was `days` ago. */
  const age = (days: number) =>
    db
      .update(sessions)
      .set({ expiresAt: new Date(Date.now() + (7 - days) * DAY) })

  test("is renewed after a day, cookie included", async () => {
    const { ask, signIn } = visitor()
    await signIn()
    await age(2)
    const response = await ask()
    const { json } = Answer.parse(await response.json())
    expect((Date.parse(json.expiresAt) - Date.now()) / DAY).toBeCloseTo(7, 1)
    const [cookie = ""] = response.headers.getSetCookie()
    expect(cookie).toContain(`${COOKIE}=`)
    expect(cookie).toContain("Max-Age=604800")
    expect(cookie).toContain("HttpOnly")
  })

  test("isn't written again within the day", async () => {
    const { ask, signIn } = visitor()
    await signIn()
    await age(0.5)
    const [before] = await db.select().from(sessions)
    const response = await ask()
    expect(response.headers.getSetCookie()).toEqual([])
    expect(await db.select().from(sessions)).toEqual([before])
  })

  test("isn't renewed for a page: its cookie couldn't go with it any more", async () => {
    const { signIn, jar } = visitor()
    await signIn()
    await age(2)
    const [before] = await db.select().from(sessions)
    const cookie = `${COOKIE}=${jar.get(COOKIE)}`
    const request = new Request(`${ORIGIN}/leads`, { headers: { cookie } })
    const config = { db, secret: authSecret }
    const { session, cookies } = await readSession(config, request, {
      isRenewed: false,
    })
    expect(session?.sessionId).toBe(before?.id)
    expect(cookies).toEqual([])
    expect(await db.select().from(sessions)).toEqual([before])
  })

  test("signed out while it is being renewed: 401", async () => {
    const { ask, signIn } = visitor()
    await signIn()
    await age(2)
    await db.execute("reset role")
    await db.execute(
      `create function vanish() returns trigger language plpgsql
       as 'begin return null; end'`
    )
    await db.execute(
      `create trigger vanish before update on sessions
       for each row execute function vanish()`
    )
    onTestFinished(async () => {
      await db.execute("reset role")
      await db.execute("drop function vanish cascade")
      await actAsApp()
    })
    expect(await seen(await ask())).toEqual(SIGN_IN_FIRST)
  })
})

test("a database that fails is INTERNAL, not 'signed out'", async () => {
  const { ask, signIn } = visitor()
  await signIn()
  const logs = captureLogs()
  await db.execute("reset role")
  await db.execute("alter table sessions rename to gone")
  onTestFinished(async () => {
    await db.execute("alter table gone rename to sessions")
    await actAsApp()
  })
  const response = await ask()
  expect(response.status).toBe(500)
  expect(await response.json()).toMatchObject({ json: { code: "INTERNAL" } })
  logs.expectLogged("foundation.db.failed", { code: "42P01" })
})

describe("hasSessionCookie: may this browser see a page", () => {
  const ask = (
    cookie: string,
    {
      origin = ORIGIN,
      secret = authSecret,
    }: { origin?: string; secret?: string } = {}
  ) => hasSessionCookie(new Request(origin, { headers: { cookie } }), secret)

  /** The cookies of a browser, as it sends them. */
  const sent = (jar: Map<string, string>) =>
    [...jar].map((pair) => pair.join("=")).join("; ")

  test("yes, with the cookie of a finished sign-in", async () => {
    const { signIn, typePassword, jar } = visitor()
    await typePassword()
    expect(sent(jar)).not.toBe("")
    expect(await ask(sent(jar))).toBe(false)
    await signIn()
    expect(await ask(`a=b; ${sent(jar)}`)).toBe(true)
  })

  test("no, with one we didn't sign", async () => {
    const { signIn, jar } = visitor()
    await signIn()
    const signed = jar.get(COOKIE) ?? ""
    const bare = COOKIE.replace("__Host-", "")
    expect(await ask("")).toBe(false)
    expect(await ask(`${COOKIE}=`)).toBe(false)
    expect(await ask(`${COOKIE}=made-up`)).toBe(false)
    expect(await ask(`${COOKIE}=x${signed}`)).toBe(false)
    expect(await ask(`${COOKIE}=${signed.split(".")[0]}`)).toBe(false)
    // Any site next door can set one without the prefix.
    expect(await ask(`${bare}=${signed}`)).toBe(false)
    expect(await ask(sent(jar), { secret: `${authSecret}!` })).toBe(false)
  })

  test("no, with another cookie of ours under its name", async () => {
    const { typePassword, jar } = visitor()
    await typePassword()
    // The password alone gets this one, signed by us like any other.
    const halfway = jar.get(COOKIE.replace("session_token", "two_factor"))
    expect(halfway).toBeDefined()
    expect(await ask(`${COOKIE}=${halfway}`)).toBe(false)
  })

  test("on this machine, without https, its name has no prefix", async () => {
    const { signIn, jar } = visitor()
    await signIn()
    const signed = jar.get(COOKIE) ?? ""
    const bare = COOKIE.replace("__Host-", "")
    const here = { origin: "http://localhost:4318" }
    expect(await ask(`${bare}=${signed}`, here)).toBe(true)
  })

  test.each([undefined, ""])(
    "no, while the Worker's secret is %j",
    async (secret) => {
      const { signIn, jar } = visitor()
      await signIn()
      const request = new Request(ORIGIN, { headers: { cookie: sent(jar) } })
      expect(await hasSessionCookie(request, secret)).toBe(false)
    }
  )
})
