import { type ComponentProps, Suspense } from "react"
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router"
import { renderToReadableStream } from "react-dom/server"
import { afterEach, expect, test, vi } from "vite-plus/test"
import { aLead, NOW } from "#test/support/a-lead.ts"
import type { FirstLeads } from "../../contract.ts"
// The tab gets it when it is drawn. Here before a test's time runs.
import "./lead-list.tsx"
import { ifLate, LeadsTab } from "./leads-tab.tsx"

// DN-98: the Leads tab on our server, while its leads are on their way. In
// the browser: leads-tab.browser.test.tsx.
afterEach(() => void vi.useRealTimers())

const FIRST: FirstLeads = {
  view: "new",
  sourceId: "",
  page: { items: [aLead()], nextCursor: null },
  overview: {
    counts: { new: 1, saved: 0, "in-contact": 0, closed: 0, dismissed: 0 },
    sources: [],
  },
  at: NOW,
}

async function page(brought: ComponentProps<typeof LeadsTab>["brought"]) {
  const root = createRootRoute()
  const router = createRouter({
    history: createMemoryHistory({ initialEntries: ["/leads"] }),
    routeTree: root.addChildren([
      createRoute({
        getParentRoute: () => root,
        path: "/leads",
        component: () => <LeadsTab brought={brought} />,
      }),
    ]),
  })
  await router.load()
  const stream = await renderToReadableStream(
    <Suspense>
      <RouterProvider router={router} />
    </Suspense>
  )
  await stream.allReady
  return new Response(stream).text()
}

test("leads that come after the page are in what is sent after it", async () => {
  const html = await page({ later: Promise.resolve(FIRST) })
  expect(html).toContain("Larkhaven Bakery")
})

test("they don't come: the list is there without, and loads", async () => {
  const html = await page({ later: Promise.resolve(undefined) })
  expect(html).toContain("Search by name or website")
  expect(html).toContain('aria-busy="true"')
  expect(html).not.toContain("Larkhaven Bakery")
})

test("late is said once their time is over, and not when they came or you left", async () => {
  vi.useFakeTimers()
  const said: string[] = []
  const never = new Promise<undefined>(() => {})
  ifLate(never, () => said.push("never came"), 5000)
  ifLate(Promise.resolve(FIRST), () => said.push("came"), 5000)
  const leave = ifLate(never, () => said.push("left"), 5000)
  await vi.advanceTimersByTimeAsync(4999)
  leave()
  expect(said).toEqual([])
  await vi.advanceTimersByTimeAsync(1)
  expect(said).toEqual(["never came"])
})
