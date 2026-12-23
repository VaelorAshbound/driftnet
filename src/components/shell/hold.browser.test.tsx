import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router"
import { expect, test } from "vite-plus/test"
import { frames, render } from "#test/browser/harness.ts"
import { Frame } from "./frame.tsx"
import { MoreButton } from "./top-bar.tsx"

// DN-14 T7a: holding a finger on the app's own links opens no browser menu.
// The browser sends "contextmenu" and opens its menu unless that is
// cancelled; a test browser makes no long press, so the event is sent here.

async function show() {
  const component = () => (
    <Frame>
      <main>
        <MoreButton />
        <a href="https://example.com/lead">Lead&apos;s site</a>
        <a href="mailto:owner@example.com">owner@example.com</a>
        <a href="tel:+15550100">+1 555 0100</a>
        <p>A line to copy</p>
      </main>
    </Frame>
  )
  const router = createRouter({
    routeTree: createRootRoute({ component }),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  })
  await router.load()
  render(<RouterProvider router={router} />)
  await expect.poll(() => document.querySelector("main")).toBeTruthy()
  await frames()
}

/** Whether the browser's menu would open for this on that element. */
const menuOpens = (selector: string, pointerType: string) => {
  const on = document.querySelector(selector)
  if (!on) throw new Error(`${selector} is not there`)
  return on.dispatchEvent(
    new PointerEvent("contextmenu", {
      pointerType,
      bubbles: true,
      cancelable: true,
    })
  )
}

const OWN = [
  "[data-slot=tab-bar] a",
  "[data-slot=tab-bar] a svg",
  "main a[aria-label=More]",
]

test("holding a finger or a pen on the app's own links: no menu", async () => {
  await show()
  const opens = OWN.filter((a) => menuOpens(a, "touch") || menuOpens(a, "pen"))
  expect(opens).toEqual([])
})

test("a right click and the keyboard's menu key keep theirs", async () => {
  await show()
  const opens = OWN.filter((a) => menuOpens(a, "mouse") && menuOpens(a, ""))
  expect(opens).toEqual(OWN)
})

test("what you may want to copy keeps it: other sites, mail, phone, text", async () => {
  await show()
  const copied = ["https", "mailto", "tel"].map((to) => `a[href^=${to}]`)
  const opens = [...copied, "main p"].map((on) => menuOpens(on, "touch"))
  expect(opens).toEqual([true, true, true, true])
})
