import { expect, type Page, test as base } from "@playwright/test"
import { appWithDeploys } from "./support/next-build"

// DN-14 T6: "A new version is ready" (ADR 0002, "Updates"), with a real
// service worker and a server that gets a new version.
const test = base.extend<{ app: Awaited<ReturnType<typeof appWithDeploys>> }>({
  app: async ({ baseURL }, use) => {
    const app = await appWithDeploys(baseURL ?? "")
    await use(app)
    app.close()
  },
})

const offer = (page: Page) => page.getByText("A new version is ready")
const settled = (page: Page) => page.waitForTimeout(1500)

/** The app open, with its worker in charge of the page. */
async function openApp(page: Page, url: string) {
  await page.goto(url)
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await page.waitForLoadState("networkidle")
  await page.evaluate(() => Object.assign(window, { __samePage: true }))
}
const samePage = (page: Page) => page.evaluate(() => "__samePage" in window)

/** The browser looks for a new version, and has it installed. */
const look = (page: Page) =>
  page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready
    await registration.update()
  })

/** The entry file the page runs, whether a worker waits, and the caches. */
const state = (page: Page) =>
  page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready
    return {
      entry: [...document.scripts].find((s) => s.src.includes("/assets/index-"))
        ?.src,
      waiting: registration.waiting !== null,
      caches: (await caches.keys()).map((name) => name.slice(0, 21)),
    }
  })

test("a new version while the app is open: offered, and one tap changes over, once", async ({
  page,
  app,
}) => {
  await openApp(page, app.url)
  app.deploy()
  await look(page)
  await expect(offer(page)).toBeVisible()
  // Nothing has moved: it waits for you.
  await settled(page)
  expect(await samePage(page)).toBe(true)
  expect(await state(page)).toMatchObject({ waiting: true })

  let loads = 0
  page.on("load", () => (loads += 1))
  await page.getByRole("button", { name: "Update" }).click()
  await expect.poll(() => loads).toBe(1)
  await settled(page)
  expect(loads).toBe(1)
  await expect(offer(page)).toHaveCount(0)
  expect(await state(page)).toEqual({
    entry: app.entry(),
    waiting: false,
    caches: ["driftnet-000000000001"],
  })
})

test("ignored, it changes nothing and doesn't come back; the next one does", async ({
  page,
  app,
}) => {
  await openApp(page, app.url)
  app.deploy()
  await look(page)
  await expect(offer(page)).toBeVisible()
  await page.getByRole("button", { name: "Close toast" }).click()
  await expect(offer(page)).toHaveCount(0)
  // The screens of the version you have still open.
  await page.getByRole("link", { name: "Leads" }).first().click()
  await expect(page.getByText("No leads yet")).toBeVisible()
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange"))
  )
  await settled(page)
  await expect(offer(page)).toHaveCount(0)
  expect(await samePage(page)).toBe(true)
  app.deploy()
  await look(page)
  await expect(offer(page)).toBeVisible()
})

// A sheet or dialog listens for the key on the document, where React is too in
// the built app. toast.browser.test.tsx has the sheet and the dialog (DN-36).
test("Escape in the offer closes it, and goes no further", async ({
  page,
  app,
}) => {
  await openApp(page, app.url)
  app.deploy()
  await look(page)
  await expect(offer(page)).toBeVisible()
  const heard = await page.evaluateHandle(() => {
    const keys: string[] = []
    document.addEventListener("keydown", (event) => keys.push(event.key))
    return keys
  })
  await page.keyboard.press("F6")
  await page.keyboard.press("Tab")
  await page.keyboard.press("Escape")
  await expect(offer(page)).toHaveCount(0)
  // F6 is the toasts’ own.
  expect(await heard.jsonValue()).toEqual(["Tab"])
})

test("opened with the new version in it: not a word, and the worker follows", async ({
  page,
  app,
}) => {
  await openApp(page, app.url)
  app.deploy()
  // The browser looks by itself when a page loads.
  await page.reload()
  await expect
    .poll(() => state(page))
    .toEqual({
      entry: app.entry(),
      waiting: false,
      caches: ["driftnet-000000000001"],
    })
  await settled(page)
  await expect(offer(page)).toHaveCount(0)
})

test("two windows: only the old one is asked, and the new one isn't touched", async ({
  page,
  context,
  app,
}) => {
  await openApp(page, app.url)
  app.deploy()
  const other = await context.newPage()
  await other.goto(app.url)
  await other.evaluate(() => Object.assign(window, { __samePage: true }))
  await expect(offer(page)).toBeVisible()
  await settled(other)
  await expect(offer(other)).toHaveCount(0)
  // The old window still needs the old files, so the worker waits.
  expect(await state(other)).toMatchObject({ waiting: true })
  await page.getByRole("button", { name: "Update" }).click()
  await expect
    .poll(() => state(page).catch(() => null))
    .toMatchObject({
      entry: app.entry(),
      waiting: false,
    })
  expect(await samePage(other)).toBe(true)
})

test("two old windows: the one left behind catches up at its next screen", async ({
  page,
  context,
  app,
}) => {
  await openApp(page, app.url)
  const other = await context.newPage()
  await openApp(other, app.url)
  app.deploy()
  await look(page)
  await expect(offer(page)).toBeVisible()
  await expect(offer(other)).toBeVisible()
  await page.getByRole("button", { name: "Update" }).click()
  await expect
    .poll(() => state(page).catch(() => null))
    .toMatchObject({ entry: app.entry(), waiting: false })
  // Its files are gone, on the server and in the cache. It stays as it is
  // until it needs one.
  expect(await samePage(other)).toBe(true)
  await other.getByRole("link", { name: "Leads" }).first().click()
  await expect(other.getByText("No leads yet")).toBeVisible()
  await expect(other).toHaveURL(`${app.url}/leads`)
  expect(await state(other)).toMatchObject({ entry: app.entry() })
})

// The browser asked once more, and "stay" kept the page but not the text.
test("left behind with something typed: asked once, and back is one step", async ({
  page,
  context,
  app,
}) => {
  await openApp(page, app.url)
  const other = await context.newPage()
  await openApp(other, `${app.url}/more/settings/company`)
  let browserAsked = 0
  other.on("dialog", (dialog) => {
    browserAsked += 1
    void dialog.accept()
  })
  app.deploy()
  await look(page)
  await expect(offer(page)).toBeVisible()
  await page.getByRole("button", { name: "Update" }).click()
  await expect
    .poll(() => state(page).catch(() => null))
    .toMatchObject({ entry: app.entry(), waiting: false })
  await other.getByRole("textbox").first().fill("Example Studio Ltd")
  await other.getByRole("link", { name: "Back to Settings" }).click()
  await other.getByRole("button", { name: "Discard changes" }).click()
  await expect(other).toHaveURL(`${app.url}/more/settings`)
  await expect
    .poll(() => state(other).catch(() => null))
    .toMatchObject({ entry: app.entry() })
  expect(browserAsked).toBe(0)
  await other.goBack()
  await expect(other).toHaveURL(`${app.url}/more/settings/company`)
})

// The sheet keeps its words over a change of screen, so nothing asked (DN-100).
test("left behind with words in the sheet: they stay, and it catches up after them", async ({
  page,
  context,
  app,
}) => {
  await openApp(page, app.url)
  const other = await context.newPage()
  await openApp(other, app.url)
  const today = other.url()
  await other.getByRole("link", { name: "Leads" }).first().click()
  const addLead = other.getByRole("button", { name: "Add a lead" }).first()
  await addLead.click()
  const words = other.getByRole("textbox", { name: "Website or name" })
  await words.fill("Example Studio Ltd")
  const old = await state(other)
  await other.evaluate(() => Object.assign(window, { __samePage: true }))
  app.deploy()
  await look(page)
  await expect(offer(page)).toBeVisible()
  await page.getByRole("button", { name: "Update" }).click()
  await expect
    .poll(() => state(page).catch(() => null))
    .toMatchObject({ entry: app.entry(), waiting: false })
  // The other window has heard of it, or this would prove nothing.
  await settled(other)
  await other.goBack()
  await expect(other).toHaveURL(today)
  await settled(other)
  await other.goForward()
  await settled(other)
  expect(await samePage(other)).toBe(true)
  await addLead.click()
  await expect(words).toHaveValue("Example Studio Ltd")
  expect(await state(other)).toMatchObject({ entry: old.entry })
  // Without them, the next screen brings the new version.
  await words.fill("")
  await other.keyboard.press("Escape")
  await expect(words).toHaveCount(0)
  await other.getByRole("link", { name: "Today" }).first().click()
  await expect
    .poll(() => state(other).catch(() => null))
    .toMatchObject({ entry: app.entry() })
})

test("a new window beside an old one, two versions later: not a word in the new one", async ({
  page,
  context,
  app,
}) => {
  await openApp(page, app.url)
  app.deploy()
  await look(page)
  await expect(offer(page)).toBeVisible()
  // That one waits. The next page opened runs the version after it.
  app.deploy()
  const other = await context.newPage()
  await other.goto(app.url)
  await expect.poll(() => state(other)).toMatchObject({ waiting: true })
  await settled(other)
  await expect(offer(other)).toHaveCount(0)
  expect(await state(other)).toMatchObject({ entry: app.entry() })
  // The old window gone, the worker decides to take over when you come back.
  // Only that: when it may is up to Chromium, which can hold it for minutes
  // after a window closes on a busy machine (ADR 0002, Known limits).
  const worker = context.serviceWorkers().at(-1)
  await worker?.evaluate(() => {
    const scope = self as unknown as { skipWaiting(): void; calls: number }
    scope.calls = 0
    scope.skipWaiting = () => (scope.calls += 1)
  })
  const back = () =>
    other.evaluate(() => document.dispatchEvent(new Event("visibilitychange")))
  const decided = () =>
    worker?.evaluate(() => (self as unknown as { calls: number }).calls)
  await back()
  await settled(other)
  expect(await decided()).toBe(0)
  await page.close()
  await expect
    .poll(async () => {
      await back()
      return decided()
    })
    .toBeGreaterThan(0)
})

test("one ignored, the next slow to install, a reload: not a word", async ({
  page,
  app,
}) => {
  await openApp(page, app.url)
  app.deploy()
  await look(page)
  await page.getByRole("button", { name: "Close toast" }).click()
  app.deploy({ installMs: 2000 })
  await page.reload()
  await page.waitForTimeout(4000)
  await expect(offer(page)).toHaveCount(0)
  await expect
    .poll(() => state(page))
    .toEqual({
      entry: app.entry(),
      waiting: false,
      caches: ["driftnet-000000000002"],
    })
})

test("Update without a connection: the app stays, and one more tap does it", async ({
  page,
  app,
}) => {
  await openApp(page, app.url)
  // What our server has is kept, once it was here.
  await page.getByRole("link", { name: "Leads" }).first().click()
  await expect(
    page.getByRole("heading", { name: "No leads yet" })
  ).toBeVisible()
  await page.getByRole("link", { name: "Today" }).first().click()
  app.deploy()
  await look(page)
  await expect(offer(page)).toBeVisible()
  app.setDown(true)
  await page.getByRole("button", { name: "Update" }).click()
  await expect(page.getByText("Couldn't update. Are you online?")).toBeVisible()
  expect(await samePage(page)).toBe(true)
  // The screens of the version you have still open.
  await page.getByRole("link", { name: "Leads" }).first().click()
  await expect(page.getByText("No leads yet")).toBeVisible()
  // One that was never open comes from the version you have, too.
  await page.getByRole("link", { name: "Deals" }).first().click()
  await expect(page.getByText("No deals yet")).toBeVisible()
  app.setDown(false)
  await page.getByRole("button", { name: "Try again" }).click()
  await expect
    .poll(() => state(page).catch(() => null))
    .toMatchObject({ entry: app.entry(), waiting: false })
})

/** Refresh (components/shell/refresh-button.tsx), and what it says. The
 *  circle: the wide menu's button presses it (refresh.spec.ts). */
const refresh = (page: Page) =>
  page
    .getByRole("button", { name: "Refresh", exact: true })
    .and(page.locator("[data-slot=refresh]"))
const says = (page: Page) => page.locator("[data-slot=refresh-says]")

test("Refresh finds the next version, also after its toast was closed", async ({
  page,
  app,
}) => {
  await openApp(page, app.url)
  await refresh(page).press("Enter")
  await expect(says(page)).toHaveText("Up to date")
  await expect(refresh(page)).not.toHaveAttribute("aria-disabled")
  app.deploy()
  for (let time = 0; time < 2; time++) {
    await refresh(page).press("Enter")
    await expect(offer(page)).toBeVisible()
    await expect(says(page)).not.toHaveText("Up to date")
    await page.getByRole("button", { name: "Close toast" }).click()
    await expect(offer(page)).toHaveCount(0)
    await expect(refresh(page)).not.toHaveAttribute("aria-disabled")
  }
  expect(await samePage(page)).toBe(true)
})

test("Refresh without a connection says so, and the screen stays", async ({
  page,
  app,
}) => {
  await openApp(page, app.url)
  app.setDown(true)
  await refresh(page).press("Enter")
  await expect(
    page.getByText("Couldn't refresh. Are you online?")
  ).toBeVisible()
  await expect(says(page)).not.toHaveText("Up to date")
  await expect(page.getByText("All clear")).toBeVisible()
  await expect(refresh(page)).not.toHaveAttribute("aria-disabled")
  app.setDown(false)
  await refresh(page).press("Enter")
  await expect(says(page)).toHaveText("Up to date")
})

test("Refresh failing twice: a new message takes the first one's place", async ({
  page,
  app,
}) => {
  await openApp(page, app.url)
  app.setDown(true)
  const message = page.getByText("Couldn't refresh. Are you online?")
  await refresh(page).press("Enter")
  await expect(message).toBeVisible()
  await message.evaluate((el) => el.setAttribute("data-first", ""))
  await expect(refresh(page)).not.toHaveAttribute("aria-disabled")
  await refresh(page).press("Enter")
  await expect(page.locator("[data-first]")).toHaveCount(0)
  await expect(message).toHaveCount(1)
  await expect(message).toBeVisible()
  app.setDown(false)
})

test("Refresh when nothing answers gives up, and works again after", async ({
  page,
  app,
}) => {
  await openApp(page, app.url)
  app.loseSignal()
  await refresh(page).press("Enter")
  await expect(says(page)).toHaveText("Refreshing…")
  await expect(page.getByText("Couldn't refresh. Are you online?")).toBeVisible(
    { timeout: 12_000 }
  )
  await expect(page.getByText("All clear")).toBeVisible()
  await expect(refresh(page)).not.toHaveAttribute("aria-disabled")
  app.signalBack()
  await refresh(page).press("Enter")
  await expect(says(page)).toHaveText("Up to date")
})

test("Refresh with the look for a new version lost: the screen is still refreshed", async ({
  page,
  app,
}) => {
  await openApp(page, app.url)
  app.loseLooks()
  await refresh(page).press("Enter")
  await expect(says(page)).toHaveText("Up to date", { timeout: 8000 })
})

test("Refresh says that a new version is on its way, then offers it", async ({
  page,
  app,
}) => {
  await openApp(page, app.url)
  app.deploy({ installMs: 1500 })
  await refresh(page).press("Enter")
  const coming = page.getByText("Getting a new version…")
  await expect(coming).toBeVisible()
  await expect(offer(page)).toBeVisible()
  await expect(coming).toHaveCount(0)
  await expect(page.locator("[data-slot=toast]")).toHaveCount(1)
})

test("the toasts' file doesn't arrive: the app stands without them", async ({
  page,
}) => {
  await page.route(/\/assets\/toasts-[\w-]+\.js$/, (route) => route.abort())
  await page.goto("/")
  await page.waitForLoadState("networkidle")
  await page.getByRole("link", { name: "Leads" }).first().click()
  await expect(page.getByText("No leads yet")).toBeVisible()
})
