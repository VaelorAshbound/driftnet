import { like, sql } from "drizzle-orm"
import type { PgliteDatabase } from "drizzle-orm/pglite"
import { beforeAll, describe, expect, test } from "vite-plus/test"
import { z } from "zod"
import { tellOwner } from "#/modules/foundation/auth/notice.ts"
import { sessions, verifications } from "#/modules/foundation/schema.ts"
import { freshDatabase } from "#test/support/database.ts"
import { captureLogs } from "#test/support/logs.ts"
import {
  email,
  openBrowser,
  outbox,
  password,
  rightCode,
  useOwner,
  wrongCode,
} from "#test/support/sign-in.ts"

// DN-19: new backup codes, and what the owner gets a mail about.
const MINUTE = 60_000
const owner = useOwner()
let db: PgliteDatabase
beforeAll(() => void ({ db } = owner))

async function signedIn() {
  const browser = openBrowser(db)
  await browser.typePassword()
  await db.delete(verifications).where(like(verifications.identifier, "totp-%"))
  await browser.typeCode(rightCode())
  return browser
}
type Browser = ReturnType<typeof openBrowser>
const told = () => outbox.map(({ template }) => template)
const codeOf = async (response: Response) =>
  z.object({ code: z.string() }).parse(await response.json()).code
const timePasses = () =>
  db.update(verifications).set({ expiresAt: new Date(Date.now() - 1) })
const signedInLongAgo = () =>
  db.update(sessions).set({ createdAt: new Date(Date.now() - 16 * MINUTE) })

describe("backup codes", () => {
  const renew = (browser: Browser, typed = password) =>
    browser.post("/two-factor/generate-backup-codes", { password: typed })

  test("the page says how many are left, never which", async () => {
    captureLogs()
    const browser = openBrowser(db)
    await browser.typePassword()
    await browser.post("/two-factor/verify-backup-code", {
      code: owner.backupCodes[0],
    })
    const answer = z
      .object({ json: z.unknown() })
      .parse(await (await browser.call("account/get")).json())
    expect(answer.json).toEqual({
      email,
      backupCodesLeft: 9,
      emailChange: null,
    })
  })

  test("new ones end the old ones, and the owner hears of it", async () => {
    const logs = captureLogs()
    const here = await signedIn()
    const { backupCodes } = z
      .object({ backupCodes: z.array(z.string()) })
      .parse(await (await renew(here)).json())
    expect(backupCodes).toHaveLength(10)
    const page = await (await here.call("account/get")).text()
    expect(page).toContain('"backupCodesLeft":10')
    logs.expectLogged("foundation.backup-codes.renewed")
    expect(told()).toEqual(["backup-codes-changed"])
    expect(JSON.stringify(logs.lines)).not.toContain(backupCodes[0])

    const browser = openBrowser(db)
    await browser.typePassword()
    const verify = (code = "") =>
      browser.post("/two-factor/verify-backup-code", { code })
    expect((await verify(owner.backupCodes[0])).status).toBe(401)
    expect((await verify(backupCodes[0])).status).toBe(200)
  })

  test("need the password and a sign-in of just now", async () => {
    captureLogs()
    const here = await signedIn()
    expect(await codeOf(await renew(here, "not the password"))).toBe(
      "INVALID_PASSWORD"
    )
    await signedInLongAgo()
    expect(await codeOf(await renew(here))).toBe("SESSION_NOT_FRESH")
    expect((await renew(openBrowser(db))).status).toBe(401)
    expect(told()).toEqual([])
  })
})

describe("the owner hears of", () => {
  test("a wrong code after the right password", async () => {
    captureLogs()
    const browser = openBrowser(db)
    await browser.typePassword()
    await browser.typeCode(wrongCode())
    expect(outbox).toMatchObject([{ to: email, template: "wrong-code" }])
  })

  test("nothing when the ten minutes for the code were over", async () => {
    captureLogs()
    const late = openBrowser(db)
    await late.typePassword()
    await timePasses()
    expect((await late.typeCode(wrongCode())).status).toBe(401)
    expect(told()).toEqual([])
  })

  test("nothing when the password was wrong or the code right", async () => {
    captureLogs()
    await openBrowser(db).typePassword("not the password")
    await signedIn()
    expect(outbox).toEqual([])
  })
})

test("a database that fails meanwhile fails no change that is done", async () => {
  const logs = captureLogs()
  const broken = await freshDatabase()
  await broken.execute(sql`drop table "users" cascade`)
  const sent: string[] = []
  const mailer = {
    send: async (to: string) => sent.push(to) > 0,
    later: () => {},
  }
  await tellOwner(broken, mailer, "passkeyAdded")
  expect(sent).toEqual([])
  expect(JSON.stringify(logs)).toContain("foundation.db.failed")
})
