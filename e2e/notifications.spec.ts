import AxeBuilder from "@axe-core/playwright"
import { expect, type Page } from "@playwright/test"
import { VAPID_PUBLIC_KEY } from "../src/lib/vapid"
import { open } from "./screens"
import { test } from "./support/own-app"

// DN-23: Notifications on the built Worker, with its own database. What each
// answer does: src/modules/foundation/ui/notifications/. Nothing is ever
// sent here: the subscription is made up, and "Send a test" isn't tapped.

/** A browser that subscribes without asking Google for an address. */
const pretend = (page: Page, name: string) =>
  page.addInitScript(
    ([device, p256dh]) => {
      let mine: object | null = null
      const make = (key: Uint8Array<ArrayBuffer>) => {
        const endpoint = `https://fcm.googleapis.com/fcm/send/${device}`
        const keys = { p256dh, auth: "AAAAAAAAAAAAAAAAAAAAAA" }
        return {
          endpoint,
          options: { applicationServerKey: key.buffer },
          toJSON: () => ({ endpoint, expirationTime: null, keys }),
          unsubscribe: async () => {
            mine = null
            return true
          },
        }
      }
      Object.assign(PushManager.prototype, {
        getSubscription: async () => mine,
        subscribe: async (how: {
          applicationServerKey: Uint8Array<ArrayBuffer>
        }) => (mine = make(how.applicationServerKey)),
      })
      let permission = "default"
      Object.defineProperty(Notification, "permission", {
        get: () => permission,
      })
      Notification.requestPermission = async () => {
        permission = "granted"
        return "granted"
      }
    },
    [name, VAPID_PUBLIC_KEY] as const
  )

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true })

test("two devices: turned on, muted, and one removed by the other", async ({
  browser,
  app: { origin, signedIn },
}) => {
  const complaints: string[] = []
  async function device(name: string) {
    const context = await browser.newContext({
      baseURL: origin,
      storageState: signedIn,
      viewport: { width: 412, height: 869 },
    })
    const page = await context.newPage()
    page.on("pageerror", (error) => complaints.push(error.message))
    await pretend(page, name)
    await open(page, "/more/notifications")
    await button(page, "Turn on notifications").click()
    await expect(
      page.getByText("Notifications are on. Send a test to see one.")
    ).toBeVisible()
    await expect(
      page.getByRole("heading", { name: "This device" })
    ).toBeFocused()
    return page
  }
  const here = await device("phone")
  const there = await device("laptop")

  // What is muted is so on every device.
  const replies = here.getByRole("switch", { name: "Replies" })
  await expect(replies).toBeChecked()
  const saved = here.waitForResponse(/\/push\/setMuted$/)
  await replies.click()
  expect((await saved).status()).toBe(200)
  await there.getByRole("switch", { name: "Payments" }).click()
  await expect(
    there.getByText("These changed on another device.")
  ).toBeVisible()
  await expect(there.getByRole("switch", { name: "Replies" })).not.toBeChecked()

  const others = there.getByRole("region", { name: "Other devices" })
  await others.getByRole("button", { name: /^Remove / }).click()
  await expect(others.getByRole("button", { name: /^Undo/ })).toBeFocused()
  const { violations } = await new AxeBuilder({ page: there }).analyze()
  expect(violations).toEqual([])

  // The phone finds out when you come back to it.
  await here.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange"))
  )
  await expect(here.getByRole("alert")).toContainText(
    "This device stopped getting notifications"
  )
  await others.getByRole("button", { name: /^Undo/ }).click()
  await expect(others.getByRole("button", { name: /^Remove / })).toBeFocused()

  await button(there, "Turn off here").click()
  await expect(button(there, "Turn on notifications")).toBeVisible()
  expect(complaints).toEqual([])
})
