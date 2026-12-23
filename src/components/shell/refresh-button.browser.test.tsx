import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router"
import { afterEach, expect, test } from "vite-plus/test"
import { commands } from "vite-plus/test/browser"
import {
  failuresInStates,
  finished,
  inTheme,
  pointContrast,
  render,
  slot,
  wallpaperReady,
} from "#test/browser/harness.ts"
import { RefreshButton } from "./refresh-button.tsx"

// DN-14 T7c: how the Refresh circle looks at each point (docs/design/
// screens.md, Everywhere). What it does: pull.test.ts, refresh.test.ts,
// e2e/refresh.spec.ts.

afterEach(async () => {
  await commands.emulateMedia({ reducedMotion: "no-preference" })
  await inTheme("light")
})

/** Turning, the corners of the arrow's box reach the circle's rim. */
async function turnedStill(circle: HTMLElement) {
  circle.click()
  await expect.poll(() => circle.dataset.phase).toBe("busy")
  for (const turn of circle.getAnimations({ subtree: true })) {
    turn.pause()
    turn.currentTime = 0
  }
}

/** The circle, in its place, on a router that never gets done. */
async function show() {
  const router = createRouter({
    routeTree: createRootRoute({
      component: RefreshButton,
      notFoundComponent: RefreshButton,
    }),
    history: createMemoryHistory(),
  })
  await router.load()
  render(<RouterProvider router={router} />)
  router.invalidate = () => new Promise(() => {})
  await expect
    .poll(() => document.querySelector("[data-slot=refresh][data-ready]"))
    .toBeTruthy()
  await wallpaperReady()
  const circle = slot(document.body, "refresh")
  circle.style.setProperty("--pulled", "1")
  await finished(circle)
  return circle
}

test("its arrow can be seen in every state, by day and at night", async () => {
  const circle = await show()
  const failures = await failuresInStates(
    circle,
    circle,
    [
      { name: "pulled" },
      {
        name: "armed",
        enter: () => void circle.setAttribute("data-armed", ""),
        leave: () => void circle.removeAttribute("data-armed"),
      },
      { name: "busy", enter: () => turnedStill(circle) },
    ],
    3
  )
  expect(failures).toEqual([])
  expect(circle.dataset.phase).toBe("busy")
})

test("by day, a rim says that letting go is enough: 3:1 on the fill", async () => {
  const circle = await show()
  const rim = () => pointContrast(circle, [2, 26], [6, 26])
  expect(await rim()).toBeLessThan(1.5)
  circle.setAttribute("data-armed", "")
  await finished(circle)
  expect(await rim()).toBeGreaterThanOrEqual(3)
})

test("under the finger only its size moves by itself; with reduced motion nothing", async () => {
  const circle = await show()
  const moves = () => getComputedStyle(circle).transitionProperty
  circle.setAttribute("data-pulling", "")
  expect(moves()).toBe("scale")
  await commands.emulateMedia({ reducedMotion: "reduce" })
  expect(moves()).toBe("none")
})
