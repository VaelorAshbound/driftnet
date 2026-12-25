import { call } from "@orpc/server"
import { eq } from "drizzle-orm"
import { afterEach, describe, expect, test, vi } from "vite-plus/test"
import type { z } from "zod"
import { newId } from "#/lib/ids.ts"
import { callOf } from "#test/support/context.ts"
import { freshDatabase } from "#test/support/database.ts"
import { captureLogs } from "#test/support/logs.ts"
import { foundationRouter } from "../api/router.ts"
import {
  type OwnerSession,
  type SectionValue,
  type SettingsChange,
  SettingsSections,
} from "../contract.ts"
import { readLegalIdentity } from "../legal.ts"
import { settings } from "../schema.ts"
import { readSettings } from "./settings.ts"

const IDENTITY: SectionValue<"identity"> = {
  publicName: "Vaelor Ashbound",
  brand: "RuntimeDrift",
  portfolioUrl: "https://runtimedrift.dev",
  teamUrl: "",
  signature: "Vaelor Ashbound\nRuntimeDrift",
}
const COMPANY: SectionValue<"company"> = {
  registeredName: "Example Studio Ltd",
  postalAddress: {
    street: "12 Harbour Row",
    town: "Larkhaven",
    postcode: "",
    country: "Exampleland",
  },
  teamLine: "",
  isPastClient: false,
}
const OFFER = {
  offerId: newId<"Offer">(),
  name: "Speed fix",
  priceCents: { min: 100, max: 200 },
  days: { min: 1, max: 2 },
}
const SCHEDULE: SectionValue<"schedule"> = {
  timeZone: "UTC",
  quietHours: { start: "22:00", end: "07:00" },
  sendWindow: { start: "09:00", end: "17:00" },
}
const LEGAL = "Jordan Sample"
const { settings: ours, legal } = foundationRouter

async function owned() {
  const db = await freshDatabase()
  const session: OwnerSession = {
    ownerId: newId(),
    sessionId: newId(),
    method: "passkey",
    expiresAt: new Date(),
  }
  const context = callOf({
    db,
    readSession: async () => ({ session, cookies: [] }),
  })
  return {
    db,
    get: () => call(ours.get, undefined, { context }),
    save: (change: z.input<typeof SettingsChange>) =>
      call(ours.update, change, { context }),
    getLegal: () => call(legal.get, undefined, { context }),
    saveLegal: (legalName: string, expectedVersion: number) =>
      call(legal.update, { legalName, expectedVersion }, { context }),
  }
}
const newIdentity = (patch: Partial<typeof IDENTITY>, expectedVersion = 0) =>
  ({ section: "identity", patch, expectedVersion }) as const

afterEach(() => vi.restoreAllMocks())

test("before the first save nothing is set, and it says so", async () => {
  const { db, get, getLegal } = await owned()
  const none = { value: null, version: 0 }
  expect(await get()).toEqual({
    identity: none,
    company: none,
    offers: none,
    goals: none,
    schedule: none,
    isLegalNameSet: false,
  })
  expect(await getLegal()).toEqual({ legalName: null, version: 0 })
  const notSet = { ok: false, reason: "NOT_SET" }
  expect(await readSettings(db, "offers")).toEqual(notSet)
  expect(await readLegalIdentity(db)).toEqual(notSet)
})

test("each section is saved and read back, with a version of its own", async () => {
  const { db, get, save } = await owned()
  const values = {
    identity: IDENTITY,
    company: COMPANY,
    offers: { items: [OFFER] },
    goals: { monthlyTargetsCents: [100, 200] },
    schedule: SCHEDULE,
  }
  for (const [section, patch] of Object.entries(values))
    expect(await save({ section, patch, expectedVersion: 0 } as never)).toEqual(
      { version: 1 }
    )
  expect(await save(newIdentity({ brand: "Drift" }, 1))).toEqual({ version: 2 })
  const { isLegalNameSet, ...sections } = await get()
  expect(isLegalNameSet).toBe(false)
  expect(sections).toEqual({
    identity: { value: { ...IDENTITY, brand: "Drift" }, version: 2 },
    company: { value: COMPANY, version: 1 },
    offers: { value: values.offers, version: 1 },
    goals: { value: values.goals, version: 1 },
    schedule: { value: SCHEDULE, version: 1 },
  })
  expect(await readSettings(db, "schedule")).toEqual({
    ok: true,
    value: SCHEDULE,
    version: 1,
  })
})

test("a save says which section and version, never what is in it", async () => {
  const { save, saveLegal } = await owned()
  const logs = captureLogs()
  await save(newIdentity(IDENTITY))
  await saveLegal(LEGAL, 0)
  logs.expectLogged("foundation.settings.updated", {
    section: "identity",
    version: 1,
  })
  logs.expectLogged("foundation.settings.updated", {
    section: "legal",
    version: 1,
  })
  const all = JSON.stringify(logs.lines)
  for (const secret of [LEGAL, IDENTITY.publicName, IDENTITY.brand])
    expect(all).not.toContain(secret)
})

describe("a save from an older version is refused, and changes nothing", () => {
  test.each([
    ["the first save, when another came first", 0],
    ["a later one", 1],
    ["a version there never was", 7],
  ])("%s", async (_, expectedVersion) => {
    const { get, save } = await owned()
    await save(newIdentity(IDENTITY))
    await save(newIdentity({ brand: "Theirs" }, 1))
    const logs = captureLogs()
    await expect(
      save(newIdentity({ ...IDENTITY, brand: "Mine" }, expectedVersion))
    ).rejects.toMatchObject({ code: "CONFLICT", status: 409 })
    logs.expectLogged("foundation.settings.conflict", {
      section: "identity",
      version: expectedVersion,
    })
    const { identity } = await get()
    expect(identity).toMatchObject({ value: { brand: "Theirs" }, version: 2 })
  })

  test("the legal name's too", async () => {
    const { getLegal, saveLegal } = await owned()
    await saveLegal(LEGAL, 0)
    await expect(saveLegal("Someone Else", 0)).rejects.toMatchObject({
      code: "CONFLICT",
    })
    expect(await getLegal()).toEqual({ legalName: LEGAL, version: 1 })
  })
})

test("a first save needs the whole section", async () => {
  const { get, save } = await owned()
  await expect(save(newIdentity({ brand: "Drift" }))).rejects.toMatchObject({
    code: "VALIDATION_FAILED",
    data: {
      issues: expect.arrayContaining([
        expect.objectContaining({ path: ["publicName"] }),
      ]),
    },
  })
  expect((await get()).identity).toEqual({ value: null, version: 0 })
})

test("the legal name: apart from the rest, for its own reader", async () => {
  const { db, get, getLegal, saveLegal } = await owned()
  expect(await saveLegal(`  ${LEGAL} `, 0)).toEqual({ version: 1 })
  expect(await getLegal()).toEqual({ legalName: LEGAL, version: 1 })
  expect(await readLegalIdentity(db)).toEqual({
    ok: true,
    value: { legalName: LEGAL },
  })
  const all = await get()
  expect(all.isLegalNameSet).toBe(true)
  expect(JSON.stringify(all)).not.toContain(LEGAL)
})

test("what is stored but unusable is told apart from not set", async () => {
  const { db, get, save } = await owned()
  await save(newIdentity(IDENTITY))
  await db
    .update(settings)
    .set({ value: { brand: "Half" } })
    .where(eq(settings.section, "identity"))
  const logs = captureLogs()
  expect(await readSettings(db, "identity")).toEqual({
    ok: false,
    reason: "INVALID",
  })
  logs.expectLogged("foundation.settings.invalid", { section: "identity" })
  expect((await get()).identity).toEqual({ value: null, version: 1 })
  expect(await save(newIdentity(IDENTITY, 1))).toEqual({ version: 2 })
})

describe("what doesn't fit isn't saved", () => {
  const offers = (offer: object) => ({ items: [{ ...OFFER, ...offer }] })
  test.each([
    ["identity", { ...IDENTITY, publicName: " " }],
    ["identity", { ...IDENTITY, brand: "Drift\r\nBcc: stranger@example.com" }],
    ["identity", { ...IDENTITY, portfolioUrl: "javascript:alert(1)" }],
    ["identity", { ...IDENTITY, signature: "1\n2\n3\n4" }],
    ["identity", { ...IDENTITY, signature: "a\rb" }],
    ["company", { ...COMPANY, postalAddress: { street: "12 Harbour Row" } }],
    ["offers", offers({ name: "" })],
    ["offers", offers({ priceCents: { min: 2, max: 1 } })],
    ["offers", offers({ priceCents: { min: 0.5, max: 1 } })],
    ["offers", offers({ days: { min: 0, max: 1 } })],
    ["goals", { monthlyTargetsCents: [] }],
    ["goals", { monthlyTargetsCents: [0] }],
    ["schedule", { ...SCHEDULE, timeZone: "Europe/Atlantis" }],
    ["schedule", { ...SCHEDULE, quietHours: { start: "24:00", end: "07:00" } }],
    ["schedule", { ...SCHEDULE, quietHours: { start: "07:00", end: "07:00" } }],
    ["schedule", { ...SCHEDULE, sendWindow: { start: "17:00", end: "09:00" } }],
  ])("%s: %j", async (section, patch) => {
    const { save } = await owned()
    await expect(
      save({ section, patch, expectedVersion: 0 } as never)
    ).rejects.toMatchObject({ message: expect.any(String) })
  })
})

test.each([
  ["a NUL", { teamUrl: "https://example.com/\u0000" }],
  ["nothing to see", { brand: "\u200B" }],
  ["half a character in an address", { teamUrl: "https://example.com/\uD83D" }],
  ["half a character", { brand: "Drift \uD83D" }],
  ["half a character in many lines", { signature: "Drift\n\uD83D" }],
])("%s isn't stored", (_, change) => {
  const { identity } = SettingsSections
  expect(identity.safeParse(IDENTITY).success).toBe(true)
  expect(identity.safeParse({ ...IDENTITY, ...change }).success).toBe(false)
})

test("an address is stored as one line, whatever was sent", () => {
  const portfolioUrl = "https://example.com/\r\nBcc: a@example.com"
  const stored = SettingsSections.identity.parse({ ...IDENTITY, portfolioUrl })
  expect(stored.portfolioUrl).toBe("https://example.com/Bcc: a@example.com")
})
