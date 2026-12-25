import AxeBuilder from "@axe-core/playwright"
import { expect, type Page } from "@playwright/test"
import { open } from "./screens"
import { test } from "./support/own-app"
import { expectServerLogged } from "./support/server-log"

// DN-26 (ADR 0013): the built app without a connection. What the worker keeps:
// src/sw-kept.test.ts. What the page asks of it: ui/kept.test.ts.
test.use({ storageState: ({ app }, use) => use(app.signedIn) })

const bar = (page: Page) => page.getByRole("main").getByText(/^Offline\./)
const LOADED = /^Offline\. Showing what was loaded at \d\d:\d\d\.$/

/** What the worker holds beside the app's own files. */
const keptHere = (page: Page) =>
  page.evaluate(async () => {
    const held: string[] = []
    for (const name of await caches.keys())
      for (const { url } of await (await caches.open(name)).keys()) {
        const { pathname, searchParams } = new URL(url)
        if (pathname.startsWith("/__kept/"))
          held.push(`${pathname.slice(8)} ${searchParams.get("name") ?? ""}`)
      }
    return held
  })

/** Opened with a connection, until this is kept too. */
async function visit(page: Page, url: string, kept: string) {
  await open(page, url)
  await expect
    .poll(() => keptHere(page), { timeout: 15_000 })
    .toEqual(expect.arrayContaining([expect.stringContaining(kept)]))
}

test("Today and Settings open without a connection, with what was loaded", async ({
  page,
  context,
  app,
}) => {
  await visit(page, `${app.origin}/`, "page /more/settings/identity")
  await visit(page, `${app.origin}/more/jobs`, "answer jobs/overview")
  await visit(page, `${app.origin}/more/settings/identity`, "answer settings/")
  await context.setOffline(true)

  await page.goto(`${app.origin}/`)
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible()
  await expect(bar(page)).toBeVisible()

  await page.goto(`${app.origin}/more/settings/identity`)
  await expect(page.getByText(LOADED)).toBeVisible()
  await expect(page.locator("[data-slot=offline-says]")).toHaveText(
    "You’re offline. What was loaded can still be read."
  )
  // It can be read, and changes nothing.
  const brand = page.getByRole("textbox", { name: "Brand", exact: true })
  const before = await brand.inputValue()
  await brand.fill("Not saved")
  await brand.press("Enter")
  const save = page.getByRole("button", { name: "Save", exact: true })
  await expect(save).toHaveAttribute("aria-disabled", "true")
  await expect(save).toHaveAccessibleDescription(/^Saving needs a connection\./)
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations).toEqual([])

  // Jobs has words of its own for it, so only those.
  await page.goto(`${app.origin}/more/jobs`)
  await expect(page.getByText(/^Showing runs as of \d\d:\d\d\./)).toBeVisible()
  await expect(bar(page)).toBeHidden()
  await page.goto(`${app.origin}/more/settings/identity`)
  await expect(page.getByText(LOADED)).toBeVisible()

  const reported = page.waitForResponse(/\/api\/client-errors$/)
  await context.setOffline(false)
  await expect(page.getByRole("main").getByText("Back online.")).toBeVisible()
  const answer = await reported
  await expectServerLogged(
    "client.error.reported",
    answer.headers()["x-request-id"] ?? "none",
    ["kind: 'serviceworker'", "Service worker opened a page offline"],
    `.e2e/own-${new URL(app.origin).port}/server.log`
  )
  await expect(page.getByRole("main").getByText("Back online.")).toBeHidden()
  page.on("dialog", (question) => void question.accept())
  await page.reload()
  await expect(brand).toHaveValue(before)
})

test("a page that isn't kept: one that says so, and a way on", async ({
  page,
  context,
  app,
}) => {
  await visit(page, `${app.origin}/`, "page /more/settings/identity")
  await context.setOffline(true)
  await page.goto(`${app.origin}/no-such-page`)
  await expect(page.getByRole("heading")).toHaveText("You’re offline")
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations).toEqual([])
  await page.getByRole("link", { name: "Go to Today" }).click()
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible()
})

test("on the sign-in page nothing is left of it, and the legal name never was", async ({
  page,
  app,
}) => {
  await visit(page, `${app.origin}/more/settings`, "answer settings/get")
  await visit(page, `${app.origin}/more/devices`, "page /more/devices")
  const held = await keptHere(page)
  expect(held.filter((one) => /legal\/|account\/|session\//.test(one))).toEqual(
    []
  )
  await page.context().clearCookies()
  await page.goto(`${app.origin}/sign-in`)
  await expect.poll(() => keptHere(page), { timeout: 15_000 }).toEqual([])
})
