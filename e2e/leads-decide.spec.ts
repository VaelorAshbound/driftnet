import { readFileSync } from "node:fs"
import AxeBuilder from "@axe-core/playwright"
import {
  type BrowserContext,
  expect,
  type Page,
  type Route,
} from "@playwright/test"
import { newId } from "../src/lib/ids"
import { open } from "./screens"
import { test } from "./support/own-app"

test.use({ leadsOf: "decide" })

// DN-70: Save, Dismiss and Undo on the built Worker, on two devices. What
// each answer does: src/modules/leads/ui/list/decide.test.ts.
async function add(page: Page, name: string) {
  const answer = await page.evaluate(
    async (json) => {
      const { status } = await fetch("/api/rpc/leads/lead/add", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ json }),
      })
      return status
    },
    { entryId: newId<"Entry">(), name }
  )
  expect(answer).toBe(200)
}

const row = (page: Page, name: string) =>
  page.getByRole("listitem").filter({
    has: page.getByRole("heading", { name, exact: true }),
  })
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true })
const message = (page: Page, title: string) =>
  page.getByRole("dialog").filter({ hasText: title })
/** Read again, as when you come back to the app. */
const comeBack = (page: Page) =>
  page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")))

test("saved, dismissed and undone, by thumb and by keyboard, on two devices", async ({
  browser,
  app: { origin, signedIn },
}) => {
  const device = (width: number, height: number): Promise<BrowserContext> =>
    browser.newContext({
      baseURL: origin,
      storageState: signedIn,
      viewport: { width, height },
    })
  const [phone, laptop] = await Promise.all([
    device(412, 869),
    device(1400, 900),
  ])
  const [page, other] = await Promise.all([phone.newPage(), laptop.newPage()])
  const errors: string[] = []
  for (const one of [page, other])
    one.on("pageerror", (error) => errors.push(error.message))

  await open(page, "/leads")
  for (const name of ["Anchor", "Beacon", "Compass", "Driftwood", "Ember"])
    await add(page, `${name} Ltd`)
  await Promise.all([page.reload(), open(other, "/leads")])
  await expect(row(page, "Ember Ltd")).toBeVisible()
  await expect(row(other, "Ember Ltd")).toBeVisible()

  // By thumb. The row goes, and Undo brings it back.
  await button(page, "Save Ember Ltd").click()
  await expect(row(page, "Ember Ltd")).toHaveCount(0)
  await expect(page.getByRole("link", { name: "1 Saved" })).toBeVisible()
  await expect(message(page, "Ember Ltd")).toContainText("Saved")
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations).toEqual([])
  await button(page, "Undo").click()
  await expect(row(page, "Ember Ltd")).toBeFocused()
  await expect(page.getByRole("link", { name: "0 Saved" })).toBeVisible()

  // The other device doesn't know yet: both want the same.
  await button(page, "Save Driftwood Ltd").click()
  await expect(row(page, "Driftwood Ltd")).toHaveCount(0)
  await button(other, "Save Driftwood Ltd").click()
  await expect(message(other, "Already saved")).toContainText("Driftwood Ltd")
  await expect(row(other, "Driftwood Ltd")).toHaveCount(0)

  // And now something else: it is said, and shown as it is.
  await button(page, "Dismiss Compass Ltd").click()
  await expect(row(page, "Compass Ltd")).toHaveCount(0)
  await button(other, "Save Compass Ltd").click()
  await expect(row(other, "Compass Ltd").getByRole("alert")).toContainText(
    "It changed on another device."
  )
  await expect(row(other, "Compass Ltd")).toContainText("Dismissed")
  await button(other, "Bring back Compass Ltd").click()
  await expect(button(other, "Save Compass Ltd")).toBeVisible()
  await comeBack(page)
  await expect(row(page, "Compass Ltd")).toBeVisible()

  // The answer gets lost on the way: it is saved, not an error.
  const saving = "**/api/rpc/leads/lead/setStatus"
  const lose = async (route: Route) => {
    expect((await route.fetch()).ok()).toBe(true)
    await route.abort()
  }
  await page.route(saving, lose, { times: 1 })
  const isMove = (one: { url(): string }) => one.url().endsWith("/setStatus")
  const lost = page.waitForEvent("requestfailed", isMove)
  await button(page, "Save Beacon Ltd").click()
  await expect(row(page, "Beacon Ltd")).toHaveCount(0)
  await lost
  await expect(message(page, "Beacon Ltd")).toContainText("Saved")
  const undone = page.waitForResponse(isMove)
  await button(page, "Undo").click()
  await expect(row(page, "Beacon Ltd")).toBeFocused()
  await expect(page.getByRole("alert")).toHaveCount(0)
  // And at our server, not only here.
  expect((await undone).ok()).toBe(true)
  await page.reload()
  await expect(row(page, "Beacon Ltd")).toBeVisible()

  // By keyboard, on the wide window: the one beside the list, then the next.
  // A key before the page's code runs is nobody's.
  await other.reload({ waitUntil: "networkidle" })
  await expect(row(other, "Ember Ltd")).toBeVisible()
  await other.keyboard.press("j")
  await expect(row(other, "Ember Ltd")).toBeFocused()
  await other.keyboard.press("s")
  await expect(row(other, "Ember Ltd")).toHaveCount(0)
  await expect(row(other, "Compass Ltd")).toBeFocused()
  await other.keyboard.press("z")
  await expect(row(other, "Ember Ltd")).toBeFocused()

  // Nothing to decide without a connection, and why.
  await phone.setOffline(true)
  await expect(button(page, "Save Ember Ltd")).toHaveAccessibleDescription(
    "Changes here need a connection."
  )
  await phone.setOffline(false)

  expect(errors).toEqual([])
  const log = readFileSync(
    `.e2e/own-${new URL(origin).port}/server.log`,
    "utf8"
  )
  expect(log).toContain("leads.lead.moved")
  expect(log).not.toMatch(/driftwood ltd/i)
  await Promise.all([phone.close(), laptop.close()])
})

// DN-98: the leads are there to read before the code is there to act.
test("taps that come before the page's code count, each once", async ({
  browser,
  app: { origin, signedIn },
}) => {
  const phone = await browser.newContext({
    baseURL: origin,
    storageState: signedIn,
    viewport: { width: 412, height: 869 },
    // It would hand out the code from its own store.
    serviceWorkers: "block",
  })
  const page = await phone.newPage()
  await open(page, "/leads")
  await add(page, "Foresail Ltd")
  await add(page, "Gangway Ltd")
  let letGo = () => {}
  const isHeld = new Promise<void>((done) => (letGo = done))
  await page.route("**/assets/*.js", async (route) => {
    await isHeld
    await route.continue()
  })
  const moves: string[] = []
  page.on("request", (one) => {
    if (one.url().endsWith("/setStatus")) moves.push(one.url())
  })
  await page.goto("/leads", { waitUntil: "commit" })
  await expect(row(page, "Foresail Ltd")).toBeVisible()
  await button(page, "Save Foresail Ltd").click()
  await button(page, "Save Foresail Ltd").click()
  await button(page, "Dismiss Gangway Ltd").click()
  letGo()
  await expect(row(page, "Foresail Ltd")).toHaveCount(0)
  await expect(row(page, "Gangway Ltd")).toHaveCount(0)
  await expect(message(page, "Gangway Ltd")).toContainText("Dismissed")
  expect(moves).toHaveLength(2)
  await phone.close()
})
