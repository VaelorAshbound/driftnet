import AxeBuilder from "@axe-core/playwright"
import { expect, type Page, test as shared } from "@playwright/test"
import { open } from "./screens"
import { test } from "./support/own-app"
import { expectServerLogged } from "./support/server-log"

// DN-25: Costs on the built Worker. What each answer does:
// src/modules/foundation/ui/costs/costs-page.test.ts.
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true })
const field = (page: Page) =>
  page.getByRole("textbox", { name: "Monthly cap, in dollars" })

test("a cap set on two devices: neither is saved over unseen", async ({
  browser,
  app: { origin, signedIn },
}) => {
  const complaints: string[] = []
  async function device() {
    const context = await browser.newContext({
      baseURL: origin,
      storageState: signedIn,
      viewport: { width: 412, height: 869 },
    })
    const page = await context.newPage()
    page.on("pageerror", (error) => complaints.push(error.message))
    await open(page, "/more/costs")
    await expect(
      page.getByRole("heading", { name: "No monthly cap" })
    ).toBeVisible()
    await button(page, "Set a cap").click()
    await expect(field(page)).toBeFocused()
    return page
  }
  const here = await device()
  const there = await device()

  await field(there).fill("80")
  await button(there, "Save cap").click()
  await expect(there.getByText("Cap saved: $80 a month.")).toBeVisible()
  await expect(button(there, "Change the cap")).toBeFocused()
  await expect(there.getByText("$0.00 of $80")).toBeVisible()

  await field(here).fill("1001")
  await field(here).press("Enter")
  await expect(field(here)).toBeFocused()
  await expect(field(here)).toHaveAccessibleDescription(
    /^Up to \$1,000 a month\./
  )
  await field(here).fill("75")
  await field(here).press("Enter")
  await expect(
    here.getByRole("heading", {
      name: "The cap changed on another device: $80.",
    })
  ).toBeFocused()
  const { violations } = await new AxeBuilder({ page: here }).analyze()
  expect(violations).toEqual([])
  await button(here, "Keep mine ($75)").click()
  await expect(here.getByText("Cap saved: $75 a month.")).toBeVisible()
  await there.reload()
  await expect(there.getByText("$0.00 of $75")).toBeVisible()
  expect(complaints).toEqual([])
})

shared("a load that fails is shown, and in the log", async ({ page }) => {
  const SUMMARY = /\/api\/rpc\/foundation\/spend\/summary/
  await page.route(SUMMARY, (route) => route.fulfill({ status: 500 }))
  const reported = page.waitForResponse(/\/api\/client-errors$/)
  await open(page, "/more/costs")
  await expect(page.getByRole("alert")).toHaveText("Costs didn’t load.")
  const answer = await reported
  expect(answer.status()).toBe(204)
  const id = answer.headers()["x-request-id"] ?? "none"
  await expectServerLogged("client.error.reported", id, [
    "kind: 'boundary'",
    "route: '/more/costs'",
    "routeId: '/_app/more/costs'",
  ])
  await page.unroute(SUMMARY)
  await button(page, "Try again").click()
  await expect(
    page.getByRole("heading", { name: "No monthly cap" })
  ).toBeFocused()
})
