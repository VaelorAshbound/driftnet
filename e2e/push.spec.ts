import { expect, test, type Page } from "@playwright/test"

// DN-9: a push delivered to the built worker (ADR 0001). The DevTools
// Protocol hands the worker a push event with our payload, the way the
// browser does when FCM delivers one; the worker must show its notification.
// The tap (notificationclick) has no DevTools command: src/sw-push.test.ts
// covers it, and the phone test proves it.

/** Delivers `data` as a push to the page's worker, through DevTools. */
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
  await cdp.send("ServiceWorker.deliverPushMessage", {
    origin: new URL(page.url()).origin,
    registrationId: await registrationId,
    data,
  })
}

/** The worker's notifications, once `count` of them are showing. */
async function notifications(page: Page, count: number) {
  return page.evaluate(async (want) => {
    const registration = await navigator.serviceWorker.ready
    for (let i = 0; i < 50; i++) {
      const shown = await registration.getNotifications()
      // TypeScript's DOM types lack `badge` (Chromium has it).
      if (shown.length >= want)
        return shown.map((n) => ({
          title: n.title,
          body: n.body,
          icon: new URL(n.icon).pathname,
          badge: new URL((n as Notification & { badge: string }).badge)
            .pathname,
          data: n.data as unknown,
        }))
      await new Promise((r) => setTimeout(r, 100))
    }
    return []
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
