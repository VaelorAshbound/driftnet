import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router"
import { renderToString } from "react-dom/server"
import { describe, expect, test } from "vite-plus/test"
import { getRouter } from "#/router"
import { RouteError } from "./route-error.tsx"

// DN-6 review: the router's built-in error page styles itself with style=""
// attributes, which the strict CSP blocks. Ours uses classes only and never
// shows the error's text (it can hold internals; the report has it).
async function renderLoaderCrash(): Promise<string> {
  const root = createRootRoute({ component: Outlet })
  const boom = createRoute({
    getParentRoute: () => root,
    path: "/boom",
    loader: () => {
      throw new Error("password=hunter2 at src/db.ts:12")
    },
  })
  const router = createRouter({
    routeTree: root.addChildren([boom]),
    history: createMemoryHistory({ initialEntries: ["/boom?tab=2"] }),
    defaultErrorComponent: RouteError,
    isServer: true,
  })
  await router.load()
  return renderToString(<RouterProvider router={router} />)
}

describe("RouteError", () => {
  test("a loader crash renders it, with no style attribute", async () => {
    const html = await renderLoaderCrash()
    expect(html).toContain('role="alert"')
    expect(html).toContain("Something went wrong")
    expect(html).not.toMatch(/\sstyle="/)
  })

  test("it never shows the error's own text", async () => {
    const html = await renderLoaderCrash()
    expect(html).not.toContain("hunter2")
    expect(html).not.toContain("src/db.ts")
  })

  test("it links to a fresh load of the same page", async () => {
    const html = await renderLoaderCrash()
    expect(html).toContain('<a href="/boom?tab=2">Reload the page</a>')
  })

  test("the app's router uses it for every route", () => {
    expect(getRouter().options.defaultErrorComponent).toBe(RouteError)
  })
})
