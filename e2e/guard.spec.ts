import { expect, test } from "@playwright/test"
import { isOpenToAll } from "../src/lib/sign-in-page"
import { SCREENS } from "./screens"
import { SIGNED_OUT, apiFrom, owner, rightCode } from "./support/owner"

// DN-17, ADR 0008: no page without signing in, on the built Worker with its
// real secret. The rules themselves: src/server/entry-guard.test.ts.
test.describe("nobody signed in", () => {
  test.use(SIGNED_OUT)

  test("every address leads to the sign-in page", async ({ request }) => {
    for (const path of Object.keys(SCREENS).filter((p) => !isOpenToAll(p))) {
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

  test("signed out from another device: this one leaves, and says so", async ({
    page,
    request,
    baseURL,
  }) => {
    const elsewhere = apiFrom(request, baseURL, "192.0.2.15")
    const { email, password } = owner()
    await elsewhere("/api/auth/sign-in/email", { email, password })
    const code = await rightCode()
    await elsewhere("/api/auth/two-factor/verify-totp", { code })
    // The same sign-in, on this device too.
    const { cookies } = await request.storageState()
    await page.context().addCookies(cookies)
    await page.goto("/more/jobs")
    await page.waitForLoadState("networkidle")
    await expect(page).toHaveURL("/more/jobs")

    await elsewhere("/api/auth/sign-out")
    await page.reload()
    await expect(page).toHaveURL("/sign-in?next=%2Fmore%2Fjobs&why=signed-out")
    await expect(page.getByRole("status")).toHaveText(
      "You were signed out on this device."
    )
    // The dead cookie went with the answer: no way back by itself.
    await page.goto("/")
    await expect(page).toHaveURL("/sign-in?next=%2F")
  })
})

test("who is signed in gets the page itself", async ({ page }) => {
  const answer = await page.goto("/more/jobs")
  expect(answer?.status()).toBe(200)
  expect(answer?.request().redirectedFrom()).toBeNull()
  await expect(page).toHaveURL("/more/jobs")
})
