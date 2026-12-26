import { readFileSync } from "node:fs"
import AxeBuilder from "@axe-core/playwright"
import { expect, type Page } from "@playwright/test"
import { newId } from "../src/lib/ids"
import { open } from "./screens"
import { test } from "./support/own-app"

test.use({ leadsOf: "list" })

// DN-69: the Leads tab on the built Worker, with leads of its own. What each
// answer does: src/modules/leads/ui/list/*.test.ts(x).
/** As the owner's own screen would (its form is DN-71's). */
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

test("the leads, page after page, searched, and back to where you were", async ({
  browser,
  app: { origin, signedIn },
}) => {
  const context = await browser.newContext({
    baseURL: origin,
    storageState: signedIn,
    viewport: { width: 412, height: 869 },
  })
  const page = await context.newPage()
  const complaints: string[] = []
  const urls: string[] = []
  page.on("pageerror", (error) => complaints.push(error.message))
  page.on("console", (message) => {
    if (message.type() === "error") complaints.push(message.text())
  })
  page.on("request", (request) => urls.push(request.url()))
  const rows = page.getByRole("region", { name: "New" }).getByRole("listitem")
  const field = page.getByRole("searchbox")

  await open(page, "/leads")
  await expect(page.getByText("No leads yet")).toBeVisible()
  const examples = Array.from({ length: 30 }, (_, nth) => `Example ${nth + 1}`)
  await Promise.all(examples.map((name) => add(page, name)))
  await add(page, "Larkhaven Bakery")
  // They come with the page (ADR 0017): the list asks for nothing.
  const asks = () => urls.filter((url) => /lead\/(list|overview)$/.test(url))
  const before = asks().length
  const answer = await page.reload()
  expect(answer?.headers()["x-holds-data"]).toBe("leads")
  expect(await answer?.text()).toContain("Larkhaven Bakery")
  await page.waitForLoadState("networkidle")
  expect(asks()).toHaveLength(before)
  await expect(rows.first()).toContainText("Larkhaven Bakery")
  await expect(rows).toHaveCount(25)
  await expect(page.getByRole("link", { name: "31 New" })).toBeVisible()
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations).toEqual([])

  // What the service worker keeps to read offline has none of them.
  const kept = async () =>
    page.evaluate(async () => {
      const pages: string[] = []
      for (const name of await caches.keys()) {
        const cache = await caches.open(name)
        for (const request of await cache.keys())
          if (request.url.includes("/__kept/page"))
            pages.push((await (await cache.match(request))?.text()) ?? "")
      }
      return pages
    })
  await expect.poll(async () => (await kept()).length).toBeGreaterThan(5)
  expect((await kept()).join("")).not.toMatch(/Larkhaven|Example \d/)

  // The rest comes by itself, each of them once.
  await rows.last().scrollIntoViewIfNeeded()
  await expect(rows).toHaveCount(31)
  const names = await rows.getByRole("heading").allTextContents()
  expect(new Set(names).size).toBe(31)

  // The words of a search are in no address, and are there again after a
  // reload, and after another tab.
  await field.fill("larkhaven")
  await expect(rows).toHaveCount(1)
  await expect(page).toHaveURL("/leads")
  await page.reload()
  await expect(field).toHaveValue("larkhaven")
  await expect(rows).toHaveCount(1)
  await page.getByRole("link", { name: "0 Saved" }).click()
  await expect(page).toHaveURL("/leads?view=saved")
  await expect(
    page.getByRole("heading", { name: "Nothing found" })
  ).toBeVisible()
  await page.getByRole("link", { name: "Today" }).click()
  await expect(page).toHaveURL("/")
  await page.goBack()
  await expect(page).toHaveURL("/leads?view=saved")
  await expect(field).toHaveValue("larkhaven")
  await page.goBack()
  await expect(page).toHaveURL("/leads")
  await expect(rows).toHaveCount(1)

  // Typed before the list's code is here: it is still there, and asked for.
  let come = () => {}
  const code = new Promise<void>((done) => (come = done))
  await page.route(/\/assets\/lead-list-.*\.js/, async (route) => {
    await code
    await route.continue()
  })
  await page.goto("/leads")
  await field.fill("Example 7")
  come()
  await expect(rows).toHaveCount(1)
  await expect(field).toHaveValue("Example 7")
  await page.unroute(/\/assets\/lead-list-.*\.js/)

  // An address somebody changed by hand is New.
  await page.goto("/leads?view=nobody&source=%3Cb%3E")
  await expect(rows).toHaveCount(25)
  await expect(page.getByRole("link", { name: "31 New" })).toHaveAttribute(
    "aria-current",
    "page"
  )
  expect(urls.filter((url) => /larkhaven/i.test(url))).toEqual([])
  const log = readFileSync(
    `.e2e/own-${new URL(origin).port}/server.log`,
    "utf8"
  )
  expect(log).toContain("leads.lead.added")
  expect(log).not.toMatch(/larkhaven/i)
  expect(complaints).toEqual([])
  await context.close()
})
