import { expect, test } from "@playwright/test"
import { SCREENS } from "./screens"
import { SIGNED_OUT } from "./support/owner"

// DN-17, ADR 0008: no page without signing in, on the built Worker with its
// real secret. The rules themselves: src/server/entry.test.ts.
test.describe("nobody signed in", () => {
  test.use(SIGNED_OUT)

  test("every address leads to the sign-in page", async ({ request }) => {
    for (const path of Object.keys(SCREENS).filter((p) => p !== "/sign-in")) {
      const answer = await request.get(path, { maxRedirects: 0 })
      expect(answer.status(), path).toBe(303)
      expect(answer.headers()["location"]).toBe(
        `/sign-in?next=${encodeURIComponent(path)}`
      )
      expect(await answer.text()).toBe("")
    }
  })

  test("a made-up cookie doesn't open the app", async ({ page, baseURL }) => {
    await page.context().addCookies([
      {
        name: "driftnet.session_token",
        value: encodeURIComponent(`made-up.${btoa("x".repeat(32))}`),
        url: baseURL ?? "",
      },
    ])
    await page.goto("/more/jobs")
    await expect(page).toHaveURL("/sign-in?next=%2Fmore%2Fjobs")
    await expect(page.getByRole("navigation")).toHaveCount(0)
  })
})

test("who is signed in gets the page itself", async ({ page }) => {
  const answer = await page.goto("/more/jobs")
  expect(answer?.status()).toBe(200)
  expect(answer?.request().redirectedFrom()).toBeNull()
  await expect(page).toHaveURL("/more/jobs")
})
