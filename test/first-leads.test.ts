import type { PgliteDatabase } from "drizzle-orm/pglite"
import { beforeAll, expect, onTestFinished, test } from "vite-plus/test"
import { sessions } from "#/modules/foundation/schema.ts"
import { recordSightings, SightingInput, type Source } from "#/modules/leads"
import { leads } from "#/modules/leads/schema.ts"
import { actAsApp } from "#test/support/database.ts"
import { captureLogs } from "#test/support/logs.ts"
import {
  authSecret,
  openBrowser,
  ORIGIN,
  useOwner,
} from "#test/support/sign-in.ts"
import { firstLeads } from "#/server/first-leads.ts"

// DN-98: leads in a page, for whom and for whom not (ADR 0017).
const owner = useOwner()
let db: PgliteDatabase
beforeAll(() => void ({ db } = owner))

const NEW = { view: "new", sourceId: "" } as const
const AWAKE = 10_000
const OPENED = { "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" }
const map: Source = { id: "sources-places.map", name: "The map" }
const hashKey = () => "made up"

/** The owner's browser, with one lead in the list. */
async function visitor() {
  const browser = openBrowser(db)
  await browser.typePassword()
  await browser.typeCode()
  await db.delete(leads)
  await recordSightings({ db, leads: { sources: [map], hashKey } }, map, [
    SightingInput.parse({
      itemId: "1",
      seenAt: new Date(),
      kind: "business",
      name: "Larkhaven Books",
      facts: { type: "place", city: "Larkhaven" },
    }),
  ])
  const open = (
    headers: Record<string, string> = {},
    {
      asked = NEW,
      waitMs = AWAKE,
      ...more
    }: { asked?: typeof NEW; waitMs?: number; giveUpMs?: number } = {}
  ) => {
    const cookie = [...browser.jar].map((pair) => pair.join("=")).join("; ")
    const request = new Request(`${ORIGIN}/leads`, {
      headers: { ...OPENED, cookie, ...headers },
    })
    const config = { db, secret: authSecret, waitMs, ...more }
    return firstLeads(config, request, asked)
  }
  return { ...browser, open }
}

/** It answers nobody until it is let go. */
async function holdDatabase() {
  let letGo = () => {}
  let held: Promise<unknown> = Promise.resolve()
  await new Promise<void>((isHeld) => {
    held = db.transaction(() => {
      isHeld()
      return new Promise<void>((done) => (letGo = done))
    })
  })
  return async () => {
    letGo()
    await held
  }
}

const namesOf = (first: Awaited<ReturnType<typeof firstLeads>>["ready"]) =>
  first?.page.items.map(({ name }) => name)

test("the owner's page has them, as our API gives them", async () => {
  const { open, send } = await visitor()
  const { ready } = await open()
  expect(namesOf(ready)).toEqual(["Larkhaven Books"])
  const ofApi = async (path: string, json?: object) => {
    const body = JSON.stringify({ json })
    const answer = await send(`/leads/lead/${path}`, { body }, "/api/rpc")
    return ((await answer.json()) as { json: unknown }).json
  }
  const asSent = JSON.parse(JSON.stringify(ready)) as typeof ready
  expect(asSent).toMatchObject({ ...NEW, at: expect.any(Number) })
  expect(asSent?.page).toEqual(await ofApi("list", { view: "new", limit: 25 }))
  expect(asSent?.overview).toEqual(await ofApi("overview"))
})

test("a database that takes its time: the page goes out, they come after", async () => {
  const { open } = await visitor()
  const letGo = await holdDatabase()
  const { ready, later } = await open({}, { waitMs: 0 })
  expect(ready).toBeUndefined()
  await letGo()
  expect(namesOf(await later)).toEqual(["Larkhaven Books"])
})

test("a database that doesn't answer: the page ends without, and our log has why", async () => {
  const { open } = await visitor()
  const logs = captureLogs()
  const letGo = await holdDatabase()
  const { later } = await open({}, { waitMs: 0, giveUpMs: 1 })
  expect(await later).toBeUndefined()
  logs.expectLogged("leads.page.failed", { level: "error" })
  await letGo()
})

test.each([
  ["without a cookie", { cookie: "" }],
  [
    "with a cookie someone made",
    { cookie: "__Host-driftnet.session_token=x.y" },
  ],
])("nobody gets them %s", async (_, headers) => {
  const { open } = await visitor()
  expect(await open(headers)).toEqual({})
})

test("a session that is over gets none", async () => {
  const { open } = await visitor()
  await db.update(sessions).set({ expiresAt: new Date(Date.now() - 1) })
  expect(await open()).toEqual({})
})

test.each([
  ["a page inside another one", { "sec-fetch-dest": "iframe" }],
  ["a page fetched before a tap", { "sec-purpose": "prefetch;prerender" }],
])("%s has none", async (_, headers) => {
  const { open } = await visitor()
  expect(await open(headers)).toEqual({})
})

test("signed out on another device: its page has none", async () => {
  const { open } = await visitor()
  await db.delete(sessions)
  expect(await open()).toEqual({})
})

test.each(["cors", "same-origin", "no-cors", ""])(
  "what a script or the service worker asks for has none: “%s”",
  async (mode) => {
    const { open } = await visitor()
    expect(await open({ "sec-fetch-mode": mode })).toEqual({})
  }
)

test("a session in use isn't renewed: its cookie is too late for this page", async () => {
  const { open } = await visitor()
  const inFive = new Date(Date.now() + 5 * 24 * 60 * 60_000)
  await db.update(sessions).set({ expiresAt: inFive })
  expect((await open()).ready).toBeDefined()
  expect(await db.select().from(sessions)).toMatchObject([
    { expiresAt: inFive },
  ])
})

test.each(["leads", "sessions"])(
  "the database fails (%s): the page comes without, and our log has why",
  async (table) => {
    const { open, jar } = await visitor()
    const logs = captureLogs()
    await db.execute("reset role")
    await db.execute(`alter table ${table} rename to away`)
    await actAsApp()
    onTestFinished(async () => {
      await db.execute("reset role")
      await db.execute(`alter table away rename to ${table}`)
      await actAsApp()
    })
    expect(await open()).toEqual({})
    logs.expectLogged("leads.page.failed", { level: "error" })
    const written = JSON.stringify(logs.lines)
    const token = jar.get("__Host-driftnet.session_token")?.split(".")[0]
    expect(token).toMatch(/.{16}/)
    expect(written).not.toContain(token)
    expect(written).not.toContain("Larkhaven")
  }
)
