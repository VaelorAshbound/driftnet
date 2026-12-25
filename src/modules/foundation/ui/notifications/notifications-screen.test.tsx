import { RouterContextProvider } from "@tanstack/react-router"
import { renderToString } from "react-dom/server"
import { expect, test } from "vite-plus/test"
import { anyRouter } from "#test/support/any-router.ts"
import {
  STATES,
  type StateName,
  stateOf,
} from "#test/support/notifications-view.ts"
import { notificationsPage } from "./notifications-page.ts"
import NotificationsScreen from "./notifications-screen.tsx"
import { KINDS, quietLine } from "./words.ts"

// DN-23: what each state draws, without a browser.
function draw(name?: StateName) {
  const page = notificationsPage()
  const state = { ...page.state(), ...(name && stateOf(name)) }
  const given = { ...page, state: () => state }
  return renderToString(
    <RouterContextProvider router={anyRouter()}>
      <NotificationsScreen {...(name && { page: given })} />
    </RouterContextProvider>
  ).replaceAll("<!-- -->", "")
}

test("on the server it says that it loads", () => {
  const html = draw()
  expect(html).toContain("Loading notifications")
  expect(html).not.toMatch(/\sstyle=/)
})

test.each<[StateName, string[], string[]]>([
  [
    "on",
    ["Send a test", "Turn off here", "Remove Firefox on Linux"],
    ["Turn on notifications", "Remove Chrome on Android"],
  ],
  ["not asked", ["Turn on notifications", "asks you once"], ["Other devices"]],
  ["blocked", ["Allow them, then come back here."], ["Turn on notifications"]],
  ["not supported", ["choose Install app"], ["Turn on notifications"]],
  [
    "stopped working",
    ["This device stopped getting", "Turn on notifications"],
    ["Send a test"],
  ],
  ["one removed", ["Undo: Firefox on Linux", "gets nothing any more"], []],
  ["changed elsewhere", ["seeing the newest", "Quiet until 07:00"], []],
  ["offline", ["Changes here need a connection."], []],
  ["didn't load", ["Notifications didn’t load.", "Try again"], ["This device"]],
  ["loading", ["Loading notifications"], ["This device"]],
])("%s", (name, there, not) => {
  const html = draw(name)
  for (const text of there) expect(html).toContain(text)
  for (const text of not) expect(html).not.toContain(text)
})

test("a switch for each kind, on unless it is muted", () => {
  const html = draw("on")
  const switches = html.match(/<input[^>]*role="switch"[^>]*>/g) ?? []
  expect(switches).toHaveLength(KINDS.length)
  const isOff = switches.filter((one) => !one.includes(' checked=""'))
  expect(isOff).toHaveLength(1)
  expect(isOff[0]).toContain('name="system"')
  expect(Object.keys(STATES)).toHaveLength(11)
})

test("quiet hours in one line", () => {
  const quietHours = { start: "22:00", end: "07:00", timeZone: "Etc/GMT_1" }
  expect(quietLine({ quietHours, quietUntil: null })).toContain(
    "From 22:00 to 07:00, Etc/GMT 1 time."
  )
  expect(quietLine({ quietHours: null, quietUntil: null })).toBe(
    "Not set. Notifications come at any hour."
  )
})
