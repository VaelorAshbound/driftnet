import { expect, test } from "vite-plus/test"
import { thisBrowser } from "./this-browser.ts"

test("a browser without push says so, and asks the owner nothing", async () => {
  let asked = 0
  const Notification = {
    permission: "default",
    requestPermission: async () => {
      asked += 1
      return "granted"
    },
  }
  const navigator = { serviceWorker: { getRegistration: async () => {} } }
  const browser = thisBrowser({ navigator, Notification } as never, "BA")
  expect(await browser.standing()).toEqual({ kind: "unsupported" })
  expect(await browser.turnOn(false)).toEqual({ kind: "unsupported" })
  expect(asked).toBe(0)
})
