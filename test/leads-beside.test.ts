import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router"
import { createElement } from "react"
import { renderToReadableStream } from "react-dom/server"
import { expect, test } from "vite-plus/test"
import { TABS } from "#/components/shell/places.ts"
import { TabBeside } from "#/components/shell/tab-swipe.tsx"
// The tab gets it when it is drawn. Here before a test's time runs.
import "#/modules/leads/ui/list/lead-list.tsx"
import { Route } from "#/routes/_app/leads.tsx"

// DN-98 review: while a finger swipes to Leads its screen is drawn outside
// its route, where what the page brought isn't there (ADR 0005, ADR 0017).
test("the Leads tab shows beside another one that is open", async () => {
  const [, LEADS] = TABS
  const root = createRootRoute()
  const app = createRoute({ getParentRoute: () => root, id: "_app" })
  const today = createRoute({
    getParentRoute: () => app,
    path: "/",
    component: () => createElement(TabBeside, { tab: LEADS }),
  })
  const leads = Route.update({
    id: "/leads",
    path: "/leads",
    getParentRoute: () => app,
  } as never)
  const router = createRouter({
    history: createMemoryHistory({ initialEntries: ["/"] }),
    routeTree: root.addChildren([app.addChildren([today, leads as never])]),
  })
  await router.load()
  const stream = await renderToReadableStream(
    createElement(RouterProvider, { router: router as never })
  )
  await stream.allReady
  const html = await new Response(stream).text()
  expect(html).toContain("Leads")
  expect(html).toContain("Loading leads")
})
