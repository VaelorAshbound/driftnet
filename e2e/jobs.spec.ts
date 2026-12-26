import AxeBuilder from "@axe-core/playwright"
import { expect } from "@playwright/test"
import { open } from "./screens"
import { test } from "./support/own-app"

// DN-21: background jobs on the built Worker, with workerd's own queue and
// clock, and what the owner sees of them. The rules themselves:
// src/modules/foundation/jobs/*.test.ts.
test.use({ hasFailedRun: true })

test("a failed run is dismissed, and tried again; the clock starts the next", async ({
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
  page.on("pageerror", (error) => complaints.push(error.message))
  page.on("console", (message) => {
    if (message.type() === "error") complaints.push(message.text())
  })
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true })
  const all = page.getByRole("main").getByRole("listitem")
  const rows = all.filter({ hasText: "Clean up" })

  await open(page, "/more/jobs")
  await expect(rows).toHaveCount(1)
  await expect(all).toHaveCount(1)
  await expect(rows).toContainText(
    "Failed after 3 of 3 attempts: The database didn’t answer in time."
  )
  await expect(page.getByRole("radio", { name: "Failed, 1" })).toBeVisible()
  await button("Dismiss Clean up").click()
  await expect(page.getByRole("radio", { name: "Failed" })).toBeVisible()
  await button("Undo dismiss Clean up").click()

  // Its own page, and back.
  await rows.getByRole("link").click()
  await expect(page).toHaveURL(/\/more\/jobs\/[0-9a-f-]{36}$/)
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused()
  await expect(page.getByText("TIMEOUT")).toBeVisible()
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations).toEqual([])

  // Tried again: the queue brings it, and it works this time.
  await button("Retry Clean up").click()
  await expect(page.getByRole("heading", { level: 2 })).toBeFocused()
  await expect(page.getByText("Done", { exact: true })).toBeVisible({
    timeout: 20_000,
  })
  await page.getByRole("link", { name: "Back to Jobs" }).click()
  await expect(page).toHaveURL("/more/jobs")
  await expect(rows).toContainText("Done")

  // The clock's tick starts last night's, and only once.
  for (let nth = 0; nth < 2; nth += 1) {
    const tick = await page.request.get(
      "/cdn-cgi/local/scheduled?cron=7+*+*+*+*&format=json"
    )
    expect(await tick.json()).toMatchObject({ outcome: "ok" })
  }
  await page.reload()
  await expect(rows).toHaveCount(2)
  await expect(rows.first()).toContainText("Done", { timeout: 20_000 })
  await expect(rows.nth(1)).toContainText("Done")
  const forgotten = all.filter({ hasText: "Forget old leads" })
  await expect(forgotten).toHaveCount(1)
  await expect(forgotten).toContainText("Done", { timeout: 20_000 })
  await expect(all).toHaveCount(3)
  expect(complaints).toEqual([])
  await context.close()
})
