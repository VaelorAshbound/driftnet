import { expect, test } from "@playwright/test"

// DN-32: /dev/device runs in production too, so the owner can measure the
// installed app (standalone safe areas, refresh rate). It shows the
// phone's own readings and sends them nowhere.
test("the production page shows this device's readings and sends nothing", async ({
  page,
}) => {
  // Loading the page and its files is GET; anything else, or any /api
  // call, would carry something out.
  const sent: string[] = []
  page.on("request", (req) => {
    const { pathname } = new URL(req.url())
    if (req.method() !== "GET" || pathname.startsWith("/api/"))
      sent.push(`${req.method()} ${pathname}`)
  })
  await page.goto("/dev/device")
  await expect(
    page.getByRole("heading", { level: 1, name: "Device diagnostics" })
  ).toBeVisible()
  const viewport = page.viewportSize()
  await expect(
    page.getByText(`${viewport?.width ?? 0} × `).first()
  ).toBeVisible()
  // The refresh sample takes 240 frames: wait for it, then for anything
  // a late script might send.
  await expect(
    page.getByRole("heading", { level: 2, name: "Refresh rate" })
  ).toBeVisible()
  await expect(page.getByText(/\d+ Hz/).first()).toBeVisible({
    timeout: 10_000,
  })
  await page.getByRole("button", { name: /copy/i }).click()
  await page.waitForTimeout(500)
  expect(sent).toEqual([])
})
