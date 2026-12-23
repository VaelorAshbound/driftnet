import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router"
import { afterEach, expect, test } from "vite-plus/test"
import { page } from "vite-plus/test/browser"
import { createToastManager, Toaster } from "#/components/ui/toast.tsx"
import { NotFound } from "#/modules/foundation/ui/not-found.tsx"
import { finished, frames, render, slot } from "#test/browser/harness.ts"
import { Frame } from "./frame.tsx"

// DN-14 T9: a card that is the whole screen (EmptyScreen), and a toast that
// stays until it is closed ("A new version is ready"). WCAG 2.4.11: the
// card's button is never under it.
async function missingPage() {
  const manager = createToastManager()
  const root = createRootRoute({
    component: () => (
      <Toaster toastManager={manager}>
        <Frame>
          <Outlet />
        </Frame>
      </Toaster>
    ),
  })
  const missing = createRoute({
    getParentRoute: () => root,
    path: "/",
    component: NotFound,
  })
  const router = createRouter({
    routeTree: root.addChildren([missing]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  })
  await router.load()
  render(<RouterProvider router={router} />)
  const way = page.getByRole("link", { name: "Go to Today" })
  await expect.element(way).toBeVisible()
  return {
    card: slot(document.body, "card"),
    way: way.element() as HTMLElement,
    say: async () => {
      manager.add({
        title: "A new version is ready",
        actionProps: { children: "Update" },
      })
      await expect
        .poll(() => document.querySelector('[data-slot="toast"]'))
        .toBeTruthy()
      await frames()
      const toast = slot(document.body, "toast")
      await finished(toast)
      await frames()
      return toast
    },
  }
}

afterEach(async () => {
  await page.viewport(400, 869)
  document.documentElement.style.fontSize = ""
  window.scrollTo(0, 0)
})

test.each([
  { how: "text at 131%", width: 400, height: 697, font: "21px" },
  { how: "text at 150%", width: 400, height: 869, font: "24px" },
  { how: "360px, text at 150%", width: 360, height: 640, font: "24px" },
  { how: "zoomed to 200%", width: 200, height: 435, font: "16px" },
  { how: "zoomed to 400%", width: 320, height: 256, font: "16px" },
])(
  "$how: the button that has focus is clear of the toast",
  async ({ width, height, font }) => {
    await page.viewport(width, height)
    document.documentElement.style.fontSize = font
    const { way, say } = await missingPage()
    const toast = await say()
    way.focus()
    await frames()
    const { top, bottom } = way.getBoundingClientRect()
    expect(top).toBeGreaterThanOrEqual(0)
    expect(bottom).toBeLessThanOrEqual(toast.getBoundingClientRect().top)
  }
)

test("at the normal size the card stays in the middle, toast or not", async () => {
  await page.viewport(400, 869)
  const { card, say } = await missingPage()
  const middle = () => {
    const { top, bottom } = card.getBoundingClientRect()
    return (top + bottom) / 2
  }
  const style = getComputedStyle(slot(document.body, "tab-bar"))
  expect(style.position).toBe("fixed")
  // 80px of top row and air, 100px of tab bar and air: (80 + 769) / 2.
  expect(middle()).toBeCloseTo(424.5, 1)
  await say()
  expect(middle()).toBeCloseTo(424.5, 1)
})
