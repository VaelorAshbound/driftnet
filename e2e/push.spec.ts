import { expect, test, type Browser, type Page } from "@playwright/test"

// DN-9: a push delivered to the built worker (ADR 0001). The DevTools
// Protocol hands the worker a push event with our payload, the way the
// browser does when FCM delivers one; the worker must show its notification.
// The tap (notificationclick) has no DevTools command: src/sw-push.test.ts
// covers it, and the phone test proves it.

/**
 * Delivers `data` as a push to the page's worker, through DevTools, and waits
 * until the browser says its notification is on the screen. Never by asking
 * getNotifications() until it's there: Chromium deletes one that is saved but
 * not shown yet when it is asked in between, for good (DN-37).
 */
async function deliver(page: Page, data: string): Promise<void> {
  // One session: the push command needs the domain enabled on it.
  const cdp = await page.context().newCDPSession(page)
  const registrationId = new Promise<string>((resolve) => {
    cdp.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => {
      const mine = registrations.find((r) => !r.isDeleted)
      if (mine) resolve(mine.registrationId)
    })
  })
  await cdp.send("ServiceWorker.enable")
  const events: string[] = []
  cdp.on(
    "BackgroundService.backgroundServiceEventReceived",
    ({ backgroundServiceEvent }) =>
      events.push(backgroundServiceEvent.eventName)
  )
  const service = "notifications"
  await cdp.send("BackgroundService.startObserving", { service })
  await cdp.send("BackgroundService.setRecording", {
    service,
    shouldRecord: true,
  })
  await cdp.send("ServiceWorker.deliverPushMessage", {
    origin: new URL(page.url()).origin,
    registrationId: await registrationId,
    data,
  })
  await expect.poll(() => events).toContain("Notification displayed")
}

/**
 * Starts recording the worker's CSP violations (Chromium reports them on
 * the worker's own DevTools target, not the page's). Returns the list.
 */
async function cspViolations(browser: Browser): Promise<string[]> {
  const cdp = await browser.newBrowserCDPSession()
  const { targetInfos } = await cdp.send("Target.getTargets")
  const worker = targetInfos.find((t) => t.type === "service_worker")
  if (!worker) throw new Error("no service worker target")
  const { sessionId } = await cdp.send("Target.attachToTarget", {
    targetId: worker.targetId,
    flatten: false,
  })
  const blocked: string[] = []
  cdp.on("Target.receivedMessageFromTarget", ({ message }) => {
    const { method, params } = JSON.parse(message) as {
      method?: string
      params?: { issue?: { code: string; details: unknown } }
    }
    if (
      method === "Audits.issueAdded" &&
      params?.issue?.code === "ContentSecurityPolicyIssue"
    )
      blocked.push(JSON.stringify(params.issue.details))
  })
  await cdp.send("Target.sendMessageToTarget", {
    sessionId,
    message: JSON.stringify({ id: 1, method: "Audits.enable" }),
  })
  return blocked
}

/** The worker's notifications: `count` of them, on the screen by now. */
async function notifications(page: Page, count: number) {
  return page.evaluate(async (want) => {
    const registration = await navigator.serviceWorker.ready
    const shown = await registration.getNotifications()
    if (shown.length !== want)
      throw new Error(`${shown.length} notifications, not ${want}`)
    return shown.map((n) => ({
      title: n.title,
      body: n.body,
      icon: new URL(n.icon).pathname,
      // TypeScript's DOM types lack `badge` (Chromium has it).
      badge: new URL((n as Notification & { badge: string }).badge).pathname,
      data: n.data as unknown,
    }))
  }, count)
}

// Full Chromium: the default headless shell denies notifications whatever
// the test grants (as e2e/install.spec.ts, which needs it for install).
test.use({ channel: "chromium" })

test.beforeEach(async ({ page, context, baseURL }) => {
  await context.grantPermissions(["notifications"], { origin: baseURL })
  await page.goto("/")
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true))
})

test("a push shows its notification, with icon, badge and deep link", async ({
  page,
}) => {
  await deliver(
    page,
    JSON.stringify({
      title: "Driftnet",
      body: "Push works: this came from the Worker.",
      url: "/spike/push?from=push",
    })
  )
  expect(await notifications(page, 1)).toEqual([
    {
      title: "Driftnet",
      body: "Push works: this came from the Worker.",
      icon: "/icons/icon-192.png",
      badge: "/icons/monochrome-512.png",
      data: { url: "/spike/push?from=push" },
    },
  ])
})

test("a push that can't be read still shows a notification", async ({
  page,
}) => {
  await deliver(page, "not json")
  expect(await notifications(page, 1)).toEqual([
    {
      title: "Driftnet",
      body: "Something new. Open the app.",
      icon: "/icons/icon-192.png",
      badge: "/icons/monochrome-512.png",
      data: { url: "/" },
    },
  ])
})

// The icon and badge load inside the worker, under its own CSP (SW_CSP).
// Blocked, Android shows Chrome's generic icons instead of the app's.
test("the notification's icons load under the worker's CSP", async ({
  page,
  browser,
}) => {
  const blocked = await cspViolations(browser)
  await deliver(page, JSON.stringify({ title: "T", body: "B", url: "/" }))
  expect(await notifications(page, 1)).toHaveLength(1)
  // Icon loads finish after the notification shows: give them a moment.
  await page.waitForTimeout(1000)
  expect(blocked).toEqual([])
})

// The page the spike notification opens. The worker is active and
// notifications are granted (beforeEach), so the page offers the button.
test("the push page offers Enable, and says when a tap opened it", async ({
  page,
}) => {
  await page.goto("/spike/push?from=push")
  await expect(page.getByRole("heading", { name: "Push test" })).toBeVisible()
  await expect(
    page.getByText("You opened this from the notification")
  ).toBeVisible()
  await expect(
    page.getByRole("button", { name: "Enable notifications" })
  ).toBeEnabled()
})

test("opened directly, the push page has no notification message", async ({
  page,
}) => {
  await page.goto("/spike/push")
  await expect(
    page.getByRole("button", { name: "Enable notifications" })
  ).toBeVisible()
  await expect(page.getByText("from the notification")).toHaveCount(0)
})

// Test Chromium has no push service, so subscribing fails: the page must
// say so and offer the button again, not hang on "Enabling…".
test("a failed subscribe shows its error and offers Enable again", async ({
  page,
}) => {
  await page.goto("/spike/push")
  await page.getByRole("button", { name: "Enable notifications" }).click()
  await expect(page.getByText(/^Subscribing failed: \w+Error: /)).toBeVisible()
  // Said to a screen reader, and the keyboard isn't back at the start.
  await expect(page.getByRole("status")).toContainText("Subscribing failed")
  await expect(page.getByRole("status")).toBeFocused()
  await expect(
    page.getByRole("button", { name: "Enable notifications" })
  ).toBeEnabled()
})

// A first visit straight to the page, with no worker installed yet: the
// page must wait for one, not call the browser unsupported. (The page
// renders in the browser only, after the root has registered the worker.)
test("a first visit straight to the push page still finds the worker", async ({
  browser,
  baseURL,
}) => {
  const context = await browser.newContext({ baseURL })
  await context.grantPermissions(["notifications"], { origin: baseURL })
  try {
    const page = await context.newPage()
    await page.goto("/spike/push")
    await expect(
      page.getByRole("button", { name: "Enable notifications" })
    ).toBeVisible()
  } finally {
    await context.close()
  }
})
