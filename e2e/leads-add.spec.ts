import { readFileSync } from "node:fs"
import AxeBuilder from "@axe-core/playwright"
import { expect, type Page } from "@playwright/test"
import { open } from "./screens"
import { test } from "./support/own-app"

test.use({ leadsOf: "add" })

// DN-71: a lead added by hand on the built Worker. What each answer does:
// src/modules/leads/ui/add/add-lead.test.ts.
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true })
const what = (page: Page) =>
  page.getByRole("textbox", { name: "Website or name" })
const sheet = (page: Page) => page.getByRole("dialog", { name: "Add a lead" })
const message = (page: Page, title: string) =>
  page.getByRole("dialog").filter({ hasText: title })
const rows = (page: Page, name: string) =>
  page.getByRole("heading", { name, exact: true, level: 2 })

async function add(page: Page, words: string, note = "") {
  await button(page, "Add a lead").click()
  await what(page).fill(words)
  if (note) await page.getByRole("textbox", { name: "Note" }).fill(note)
  await button(page, "Add").click()
}

test("the same website is one lead, the same name is two, and nothing typed is lost", async ({
  browser,
  app: { origin, signedIn },
}) => {
  const phone = await browser.newContext({
    baseURL: origin,
    storageState: signedIn,
    viewport: { width: 412, height: 869 },
  })
  const page = await phone.newPage()
  const errors: string[] = []
  page.on("pageerror", (error) => errors.push(error.message))
  await open(page, "/leads")

  // The very first one, from the empty tab.
  await add(page, "https://www.larkhaven.example/", "Phone orders only")
  await expect(message(page, "Added")).toContainText("larkhaven.example")
  await expect(rows(page, "larkhaven.example")).toHaveCount(1)
  await add(page, "larkhaven.example")
  await expect(message(page, "You have this one already")).toBeVisible()
  await expect(rows(page, "larkhaven.example")).toHaveCount(1)

  // Two people can have one name.
  for (const count of [1, 2]) {
    await add(page, "Jordan Sample")
    await expect(rows(page, "Jordan Sample")).toHaveCount(count)
  }

  // The answer gets lost, twice in a row: added once.
  const adding = "**/api/rpc/leads/lead/add"
  await page.route(adding, async (route) => {
    await route.fetch()
    await route.abort()
  })
  await add(page, "Oakfield Tiles")
  await expect(sheet(page).getByRole("alert")).toContainText(
    "No answer from Driftnet"
  )
  await expect(what(page)).toHaveValue("Oakfield Tiles")
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations).toEqual([])
  await page.unroute(adding)
  await button(page, "Try again").click()
  await expect(sheet(page)).toHaveCount(0)
  await expect(rows(page, "Oakfield Tiles")).toHaveCount(1)

  // Without a connection it waits in the sheet.
  await button(page, "Add a lead").click()
  await what(page).fill("Saltmarsh Books")
  await phone.setOffline(true)
  await expect(sheet(page)).toContainText("You’re offline")
  await expect(button(page, "Add")).toBeDisabled()
  await phone.setOffline(false)
  await button(page, "Add").click()
  await expect(rows(page, "Saltmarsh Books")).toHaveCount(1)

  expect(errors).toEqual([])
  const log = readFileSync(
    `.e2e/own-${new URL(origin).port}/server.log`,
    "utf8"
  )
  expect(log).toContain("leads.lead.added")
  expect(log).not.toMatch(/jordan sample|larkhaven|phone orders/i)
  await phone.close()
})
