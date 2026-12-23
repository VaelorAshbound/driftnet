import { expect, type Page, test } from "@playwright/test"
import { open } from "./screens"
import { expectServerLogged } from "./support/server-log"

// DN-14 T5: a screen that fails (docs/design/screens.md §1, Error), on the
// built Worker. The Jobs screen's own code file is swapped for a broken one.
const SECRET = "password=hunter2 for jane@example.com"

/** Jobs' code file throws until `mend()`. */
async function breakJobs(page: Page) {
  let broken = true
  await page.route(/\/assets\/jobs-[\w-]+\.js$/, (route) =>
    broken
      ? route.fulfill({
          contentType: "text/javascript",
          body: `throw new Error(${JSON.stringify(SECRET)})`,
        })
      : route.continue()
  )
  return {
    mend: () => {
      broken = false
    },
  }
}

const card = (page: Page) =>
  page.getByRole("heading", { level: 2, name: "Jobs didn’t load" })

test("a broken screen: the card in the frame, and its id finds the report", async ({
  page,
}) => {
  await page.setViewportSize({ width: 400, height: 869 })
  const jobs = await breakJobs(page)
  await open(page, "/more")
  const reported = page.waitForResponse(/\/api\/client-errors$/)
  await page.getByRole("link", { name: "Jobs" }).click()
  await expect(card(page)).toBeVisible()
  await expect(page).toHaveURL("/more/jobs")

  const answer = await reported
  expect(answer.status()).toBe(204)
  const id = answer.headers()["x-request-id"] ?? "none"
  await expect(page.getByText(id)).toBeVisible()
  const line = await expectServerLogged("client.error.reported", id, [
    "kind: 'boundary'",
    "route: '/more/jobs'",
    "routeId: '/_app/more/jobs'",
  ])
  expect(line).not.toContain("jane@example.com")
  await expect(page.locator("body")).not.toContainText("hunter2")

  // The rest of the app stands: the frame, the way back, the page's edges.
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible()
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused()
  await expect(page.getByRole("link", { name: "Back to More" })).toBeVisible()
  expect(await page.getByRole("main").getAttribute("id")).toBe("main")

  // Retry loads fresh code.
  jobs.mend()
  await page.getByRole("link", { name: "Retry" }).click()
  await expect(page.getByText("No jobs yet")).toBeVisible()
  await expect(card(page)).toHaveCount(0)
})

test("opened directly, a broken screen shows the card too", async ({
  page,
}) => {
  await breakJobs(page)
  await page.goto("/more/jobs")
  await expect(card(page)).toBeVisible()
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible()
  await page.getByRole("link", { name: "Leads" }).first().click()
  await expect(page).toHaveURL("/leads")
  await expect(page.getByText("No leads yet")).toBeVisible()
})
