import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterEach, beforeEach, expect, test } from "vite-plus/test"
import { MAILS } from "../../src/modules/foundation/mail/messages.ts"
import { sendMail } from "../../src/modules/foundation/mail/send.ts"
import { catchMail, caughtMail } from "./mail-catcher.ts"

let folder = ""
beforeEach(() => {
  folder = mkdtempSync(join(tmpdir(), "driftnet-mails-"))
})
afterEach(() => rmSync(folder, { recursive: true, force: true }))

test("takes what the app sends, in order, and says it went out", async () => {
  const url = await catchMail(folder)
  const config = { apiKey: "made-up", from: "Driftnet <a@example.com>", url }
  const link = "https://app.example.test/reset-password#abc"
  const to = "owner@example.com"
  expect(await sendMail(config, to, MAILS.resetPassword({ link }))).toBe(true)
  expect(await sendMail(config, to, MAILS.passwordChanged())).toBe(true)
  const mails = caughtMail(folder)
  expect(mails.map(({ subject }) => subject)).toEqual([
    "Set a new password for Driftnet",
    "Your Driftnet password was changed",
  ])
  expect(mails[0]?.to).toEqual([to])
  expect(mails[0]?.text).toContain(link)
})

test("what isn't a mail is refused, and the next one still comes", async () => {
  const url = await catchMail(folder)
  const send = (body: string) => fetch(url, { method: "POST", body })
  expect((await send("not JSON")).status).toBe(400)
  expect(caughtMail(folder)).toEqual([])
  expect((await send('{"subject":"Hello"}')).status).toBe(200)
  expect(caughtMail(folder)).toEqual([{ subject: "Hello" }])
})
