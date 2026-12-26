import AxeBuilder from "@axe-core/playwright"
import { expect, type Page } from "@playwright/test"
import { newId } from "../src/lib/ids"
import { open } from "./screens"
import { test } from "./support/own-app"
import { expectServerLogged } from "./support/server-log"

test.use({ leadsOf: "page" })

// DN-73: a lead's own page on the built Worker. What each state says:
// src/modules/leads/ui/lead/lead-screen.test.tsx.
const ask = (page: Page, name: string, json: object) =>
  page.evaluate(
    async ([to, body]) => {
      const answer = await fetch(`/api/rpc/leads/lead/${to}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ json: body }),
      })
      return ((await answer.json()) as { json: { leadId: string } }).json
    },
    [name, json] as const
  )
const add = async (page: Page, name: string) =>
  (await ask(page, "add", { entryId: newId<"Entry">(), name })).leadId
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true })
const title = (page: Page, name: string) =>
  page.getByRole("heading", { level: 1, name, exact: true })
const row = (page: Page, leadId: string) =>
  page.locator(`main a[href="/leads/${leadId}"]`)

test("from the list to its page and back, from a message, and what is gone", async ({
  browser,
  app: { origin, signedIn },
}) => {
  const phone = await browser.newContext({
    baseURL: origin,
    storageState: signedIn,
    viewport: { width: 412, height: 600 },
  })
  const page = await phone.newPage()
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(error.message))
  await open(page, "/leads")
  // A name is a stranger's too.
  const hostile = '<img src=x onerror="throw 1">'
  const ids: string[] = []
  for (const name of [hostile, "Anchor", "Beacon", "Compass", "Ember", "Fern"])
    ids.push(await add(page, name))
  const [bad = "", anchor = ""] = ids
  await open(page, "/leads")

  // It says who it is while the rest is on its way, and what happened.
  await row(page, anchor).scrollIntoViewIfNeeded()
  const was = await page.evaluate(() => scrollY)
  expect(was).toBeGreaterThan(0)
  let goOn = () => {}
  const held = new Promise<void>((resolve) => (goOn = resolve))
  await page.route("**/lead/get", async (route) => {
    await held
    await route.continue()
  })
  await row(page, anchor).click()
  await expect(title(page, "Anchor")).toBeVisible()
  await expect(page.getByText("Loading the lead")).toBeAttached()
  goOn()
  await expect(page.getByText("Added by hand").first()).toBeVisible()
  expect(new URL(page.url()).pathname).toBe(`/leads/${anchor}`)
  await page.unroute("**/lead/get")
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations).toEqual([])

  // Back: the same place in the list, on that lead.
  await page.goBack()
  await expect(row(page, anchor)).toBeFocused()
  await expect.poll(() => page.evaluate(() => scrollY)).toBe(was)

  await row(page, bad).click()
  await expect(title(page, hostile)).toBeVisible()
  await expect(page.locator("main img")).toHaveCount(0)

  // The message after adding one opens it.
  await open(page, "/leads")
  await button(page, "Add a lead").click()
  await page.getByRole("textbox", { name: "Website or name" }).fill("Gannet")
  await button(page, "Add").click()
  // With the keyboard: the message goes, and the focus is on the new page.
  await button(page, "Open").press("Enter")
  await expect(title(page, "Gannet")).toBeFocused()
  await expect(button(page, "Open")).toHaveCount(0)

  // It doesn't load: said, reported with its number, and it comes again.
  const broken = "**/api/rpc/leads/lead/get"
  await page.route(broken, (route) => route.fulfill({ status: 500, body: "" }))
  const report = page.waitForResponse("**/api/client-errors")
  await page.reload()
  await expect(page.getByText("The lead didn’t load")).toBeVisible()
  const id = (await report).headers()["x-request-id"] ?? ""
  const file = `.e2e/own-${new URL(origin).port}/server.log`
  const line = await expectServerLogged("client.error.reported", id, [], file)
  expect(line).not.toContain("Gannet")
  await page.unroute(broken)
  await button(page, "Try again").click()
  await expect(title(page, "Gannet")).toBeVisible()

  // Deleted on another device.
  await ask(page, "erase", { leadId: anchor, isByRequest: false })
  await page.goto(`/leads/${anchor}`)
  await expect(page.getByText("This lead is gone")).toBeVisible()
  await page.getByRole("link", { name: "Back to the leads" }).click()
  await expect(title(page, "Leads")).toBeVisible()
  await expect(row(page, anchor)).toHaveCount(0)

  expect(errors).toEqual([])
  await phone.close()
})
