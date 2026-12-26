import { expect, test, vi } from "vite-plus/test"
import { thisBrowser } from "./this-browser.ts"

test("a browser without push says so, and asks the owner nothing", async () => {
  const requestPermission = vi.fn<() => Promise<string>>()
  const Notification = { permission: "default", requestPermission }
  const navigator = { serviceWorker: { getRegistration: vi.fn<() => void>() } }
  const browser = thisBrowser({ navigator, Notification } as never, "BA")
  expect(await browser.standing()).toEqual({ kind: "unsupported" })
  expect(await browser.turnOn(false)).toEqual({ kind: "unsupported" })
  expect(requestPermission).not.toHaveBeenCalled()
})
