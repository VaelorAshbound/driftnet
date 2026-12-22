import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  notFound,
} from "@tanstack/react-router"
import { renderToString } from "react-dom/server"
import { describe, expect, test } from "vite-plus/test"
import { NotFound, pageTitle } from "./not-found.tsx"

// DN-6 review: with a router-wide 404 page, TanStack Router shows a 404 in
// the deepest matched layout (fuzzy mode) and flags that match, not the
// root, so a title read from the root match alone gave /settings/xyz the
// home page's title. A loader's notFound() flags its own match too.
async function renderAt(path: string) {
  const root = createRootRoute({
    component: Outlet,
    head: ({ matches }) => ({ meta: [{ title: pageTitle(matches) }] }),
  })
  const home = createRoute({
    getParentRoute: () => root,
    path: "/",
    component: () => <h1>Home</h1>,
  })
  const settings = createRoute({
    getParentRoute: () => root,
    path: "/settings",
    component: Outlet,
  })
  const general = createRoute({
    getParentRoute: () => settings,
    path: "/general",
    component: () => <h1>General</h1>,
  })
  const missing = createRoute({
    getParentRoute: () => settings,
    path: "/gone",
    loader: () => {
      throw notFound()
    },
  })
  const router = createRouter({
    routeTree: root.addChildren([
      home,
      settings.addChildren([general, missing]),
    ]),
    history: createMemoryHistory({ initialEntries: [path] }),
    defaultNotFoundComponent: NotFound,
    isServer: true,
  })
  await router.load()
  const title = router.state.matches[0]?.meta?.find((m) => m?.title)?.title
  return { html: renderToString(<RouterProvider router={router} />), title }
}

describe("NotFound", () => {
  test.each([
    ["an unknown top-level path", "/nope"],
    ["an unknown path under a nested layout", "/settings/xyz"],
    ["a loader that throws notFound()", "/settings/gone"],
  ])("%s: the 404 page, titled as one", async (_case, path) => {
    const { html, title } = await renderAt(path)
    // One main, which the skip link and focus can reach, and one h1.
    expect(html.match(/<main\b[^>]*>/g)).toEqual([
      expect.stringContaining('id="main" tabindex="-1"'),
    ])
    expect(html.match(/<h1\b.*?<\/h1>/g)).toEqual([
      expect.stringMatching(/>Page not found<\/h1>$/),
    ])
    expect(html).toMatch(/<h2>This page doesn.*t exist<\/h2>/)
    expect(html).toMatch(/<a [^>]*href="\/"[^>]*>Go to Today<\/a>/)
    expect(html).not.toMatch(/\sstyle="/)
    expect(html).toContain('href="/"')
    expect(title).toBe("Page not found · Driftnet")
  })

  test("a page that exists keeps the plain title", async () => {
    const { html, title } = await renderAt("/settings/general")
    expect(html).toContain("<h1>General</h1>")
    expect(html).not.toContain("Page not found")
    expect(title).toBe("Driftnet")
  })
})
