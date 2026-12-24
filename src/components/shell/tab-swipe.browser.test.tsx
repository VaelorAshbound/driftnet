import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router"
import { afterEach, expect, test } from "vite-plus/test"
import { frames, render, slot } from "#test/browser/harness.ts"
import { TabScreen } from "./screen.tsx"
import { TabBar } from "./tab-bar.tsx"
import { TabSwipe } from "./tab-swipe.tsx"

// The swipe reads which tab this is from the address, here the test's own.
const address = location.href
afterEach(() => history.replaceState(null, "", address))

function touch(type: string, target: Element, x: number) {
  const finger = new Touch({ identifier: 1, target, clientX: x, clientY: 300 })
  target.dispatchEvent(
    new TouchEvent(type, { touches: [finger], bubbles: true, cancelable: true })
  )
}

test("the next tab is there as its space opens, not a frame later (DN-49)", async () => {
  history.replaceState(null, "", "/leads")
  const root = createRootRoute({
    component: () => (
      <div>
        <Outlet />
        <TabSwipe />
        <TabBar />
      </div>
    ),
  })
  const tab = (path: string, name: string) =>
    createRoute({
      getParentRoute: () => root,
      path,
      component: () => <TabScreen name={name}>Nothing yet</TabScreen>,
    })
  const router = createRouter({
    routeTree: root.addChildren([
      tab("/leads", "Leads"),
      tab("/approve", "Approve"),
    ]),
    history: createMemoryHistory({ initialEntries: ["/leads"] }),
  })
  await router.load()
  render(<RouterProvider router={router} />)
  await frames()
  const beside = slot(document.body, "beside")
  const page = beside.parentElement?.querySelector("h1")
  if (!page) throw new Error("no page to swipe")
  expect(beside.hidden).toBe(true)
  touch("touchstart", page, 300)
  touch("touchmove", page, 200)
  // Read at once: whatever comes later, a frame can come before it.
  expect(beside.hidden).toBe(false)
  expect(beside.querySelector("h1")?.textContent).toBe("Approve")
})
