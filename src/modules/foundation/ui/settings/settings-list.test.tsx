import { RouterContextProvider } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { renderToString } from "react-dom/server"
import { expect, test } from "vite-plus/test"
import { anyRouter } from "#test/support/any-router.ts"
import type { Settings } from "../../contract.ts"
import { SECTIONS } from "./sections.ts"
import SettingsSections from "./settings-list.tsx"
import { type ListState, settingsListPage } from "./settings-list-page.ts"

// DN-22: what each state of the list of sections draws, without a browser.
const none = { value: null, version: 0 }
const NOTHING: Settings = {
  identity: none,
  company: none,
  offers: none,
  goals: none,
  schedule: none,
  isLegalNameSet: false,
}
const GOALS = { value: { monthlyTargetsCents: [100] }, version: 1 }

const draw = (page: ReactNode) =>
  renderToString(
    <RouterContextProvider router={anyRouter()}>{page}</RouterContextProvider>
  ).replaceAll("<!-- -->", "")

function list(next: Partial<ListState>) {
  const page = settingsListPage()
  const state = { ...page.state(), ...next }
  return draw(<SettingsSections page={{ ...page, state: () => state }} />)
}

test("on the server it says that it loads", () => {
  const html = draw(<SettingsSections />)
  expect(html).toContain("Loading settings")
  expect(html).not.toMatch(/\sstyle=/)
})

test("each section is a link, with what waits for it", () => {
  const html = list({ settings: { ...NOTHING, goals: GOALS } })
  for (const { id, title } of SECTIONS) {
    expect(html).toContain(`href="/more/settings/${id}"`)
    expect(html).toContain(title)
  }
  expect(html).toContain("1 of 6 set")
  expect(html).toContain("$1 a month")
  expect(html.match(/Not set/g)).toHaveLength(5)
})

test("that didn't come", () => {
  const html = list({ failed: true })
  expect(html).toContain("Settings didn’t load.")
  expect(html).not.toContain("Loading settings")
})
