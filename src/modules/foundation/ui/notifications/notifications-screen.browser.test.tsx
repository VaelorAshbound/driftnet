import { RouterContextProvider } from "@tanstack/react-router"
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test"
import { commands, page as screen, userEvent } from "vite-plus/test/browser"
import {
  axeBoth,
  cutOff,
  inTheme,
  render,
  wallpaperReady,
  withLargeText,
  worstContrast,
} from "#test/browser/harness.ts"
import { anyRouter } from "#test/support/any-router.ts"
import {
  type StateName,
  STATES,
  stateOf,
} from "#test/support/notifications-view.ts"
import { notificationsPage } from "./notifications-page.ts"
import NotificationsScreen from "./notifications-screen.tsx"

// DN-23: how Notifications looks. What each tap does:
// notifications-page.test.ts.
afterEach(async () => {
  await commands.emulateMedia({ reducedMotion: "no-preference" })
  await inTheme("light")
})
beforeEach(() => screen.viewport(412, 1500))

function open(name: StateName) {
  const page = notificationsPage()
  const state = { ...page.state(), ...stateOf(name) }
  const on = { ...page.on, flip: vi.fn<typeof page.on.flip>() }
  const given = { ...page, on, state: () => state, watch: () => () => {} }
  const first = render(
    <RouterContextProvider router={anyRouter()}>
      <div className="relative flex flex-col gap-3 p-4">
        <h1>Notifications</h1>
        <NotificationsScreen page={given} />
      </div>
    </RouterContextProvider>
  )
  return { el: first.parentElement as HTMLElement, on }
}

test.each(Object.keys(STATES) as StateName[])(
  "%s: axe, and contrast as drawn",
  async (name) => {
    const { el } = open(name)
    await expect.element(screen.getByRole("heading").first()).toBeVisible()
    await commands.emulateMedia({ reducedMotion: "reduce" })
    expect(await axeBoth(el)).toEqual({ light: [], dark: [] })
    await wallpaperReady()
    for (const theme of ["light", "dark"] as const) {
      await inTheme(theme)
      const file = name.replaceAll(/\W+/g, "-")
      await screen.screenshot({
        path: `../../../../../.vitest/notifications-${file}-${theme}.png`,
      })
    }
    // WCAG leaves out what can't be pressed.
    const off = '[aria-disabled="true"], :has(> :disabled)'
    for (const no of el.querySelectorAll<HTMLElement>(off)) no.hidden = true
    for (const theme of ["light", "dark"] as const) {
      await inTheme(theme)
      expect(await worstContrast(el)).toBeGreaterThanOrEqual(4.5)
    }
  }
)

test("a switch by keyboard, called by its name and what it does", async () => {
  const { on } = open("on")
  const replies = screen.getByRole("switch", { name: "Replies", exact: true })
  await expect
    .element(replies)
    .toHaveAccessibleDescription(/^Like “2 new replies”/)
  ;(replies.element() as HTMLElement).focus()
  await userEvent.keyboard(" ")
  expect(on.flip).toHaveBeenCalledOnce()
})

test("on a narrow phone with large text nothing is cut off", async () => {
  await screen.viewport(320, 1500)
  const { el } = open("one removed")
  await expect.element(screen.getByRole("heading").first()).toBeVisible()
  expect(el.scrollWidth).toBeLessThanOrEqual(el.clientWidth)
  await withLargeText(async () => {
    await screen.screenshot({
      path: `../../../../../.vitest/notifications-one-removed-large.png`,
    })
    expect(cutOff(el)).toEqual([])
  })
})

test("offline each control says why it is off, and a switch keeps the focus", async () => {
  const { on } = open("offline")
  const replies = screen.getByRole("switch", { name: "Replies", exact: true })
  await expect
    .element(replies)
    .toHaveAccessibleDescription(/ Changes here need a connection\.$/)
  await expect.element(replies).toHaveAttribute("aria-disabled", "true")
  ;(replies.element() as HTMLElement).focus()
  await expect.element(replies).toHaveFocus()
  // The store refuses it (notifications-page.test.ts), and it stays as it was.
  await userEvent.keyboard(" ")
  expect(on.flip).toHaveBeenCalledOnce()
  await expect.element(replies).toBeChecked()
})
