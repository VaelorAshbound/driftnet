import { renderToString } from "react-dom/server"
import { expect, test } from "vite-plus/test"
import type { Id } from "#/lib/ids.ts"
import type { SignedInDevice } from "../../contract.ts"
import AccountCards from "./account-cards.tsx"
import { accountPage, type AccountState } from "./account-page.ts"
import { DevicesCard } from "./devices-card.tsx"

// DN-19: what each state of the cards draws, without a browser. How it looks
// and where the focus goes: devices-card.browser.test.tsx.
const page = accountPage()
const device = (id: string, name: string): SignedInDevice => ({
  sessionId: id as Id<"Session">,
  device: name,
  lastSeenAt: new Date(2026, 11, 23, 12),
  isCurrent: id === "1",
})
const devices = [device("1", "Chrome on Android"), device("2", "Firefox")]
const card = (next: Partial<AccountState> = {}) => {
  const at = new Date(2026, 11, 24, 12).getTime()
  const state = { ...page.state(), devices, at, ...next }
  return renderToString(<DevicesCard {...{ page, state }} />)
}

test("on the server the cards say that they load", () => {
  const html = renderToString(<AccountCards>Passkeys</AccountCards>)
  expect(html).toContain("Loading sign-in and devices")
  expect(html).toContain("Passkeys")
  expect(html).not.toMatch(/\sstyle=/)
})

test("this device first, and the day the others were active", () => {
  const html = card()
  expect(html.indexOf("This device")).toBeLessThan(html.indexOf("Firefox"))
  expect(html).toContain("Active yesterday")
  expect(html).not.toContain("Sign out all other devices")
})

test("three or more can be signed out together", () => {
  const all = [...devices, device("3", "Safari")]
  const html = card({ devices: all, busy: "sign-out-others" })
  expect(html).toContain("Sign out all other devices")
  // The button that is at it shows it; none can be pressed.
  expect(html.match(/aria-label="Signing out"/g)).toHaveLength(1)
  expect(html.match(/aria-disabled="true"/g)).toHaveLength(4)
})

test("one that was signed out already has no button any more", () => {
  const html = card({ gone: ["2"] })
  expect(html).toContain("Was already signed out")
  expect(html).not.toContain('aria-label="Sign out Firefox')
})

test("only this one, and what came of the last thing", () => {
  const html = card({
    devices: devices.slice(0, 1),
    said: { card: "devices", text: "Firefox is signed out.", again: true },
    offline: true,
  })
  expect(html).toContain("Only this device is signed in.")
  expect(html).toContain("Firefox is signed out.")
  expect(html).toContain("Sign in again")
  expect(html).toContain("Changes here need a connection.")
})
