import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router"
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test"
import { page as screen } from "vite-plus/test/browser"
import { render } from "#test/browser/harness.ts"
import { aLead } from "#test/support/a-lead.ts"
import type { TapHost } from "#/lib/early-taps.ts"
import type { FirstLeads } from "../../contract.ts"
import { type callApi, leadsPage } from "./leads-page.ts"
import { LeadsTab } from "./leads-tab.tsx"

// DN-98: the Leads tab whose leads come after the page (ADR 0017).
beforeEach(() => void vi.spyOn(performance, "now").mockReturnValue(1000))
afterEach(() => void vi.restoreAllMocks())
const counts = { new: 1, saved: 0, "in-contact": 0, closed: 0, dismissed: 0 }
const firstOf = (name: string): FirstLeads => ({
  view: "new",
  sourceId: "",
  page: { items: [aLead({ name })], nextCursor: null },
  overview: { counts, sources: [] },
  at: Date.now(),
})

/** Our API has "From the API" for it. */
async function tab(later: Promise<FirstLeads | undefined>, lateMs?: number) {
  const { page: listed, overview } = firstOf("From the API")
  const asked: string[] = []
  const ours = {
    lead: {
      list: async () => (asked.push("list"), listed),
      overview: async () => (asked.push("overview"), overview),
    },
  }
  const api = (async (ask: Parameters<typeof callApi>[0]) => ({
    kind: "done",
    value: await ask(ours as never),
  })) as typeof callApi
  const page = leadsPage({ api, report: async () => undefined })
  const root = createRootRoute()
  const router = createRouter({
    history: createMemoryHistory({ initialEntries: ["/leads"] }),
    routeTree: root.addChildren([
      createRoute({
        getParentRoute: () => root,
        path: "/leads",
        component: () => (
          <main className="p-4 pt-24">
            <h1>Leads</h1>
            <LeadsTab brought={{ later }} page={page} lateMs={lateMs} />
          </main>
        ),
      }),
    ]),
  })
  await router.load()
  render(<RouterProvider router={router} />)
  await expect.element(screen.getByRole("heading", { level: 1 })).toBeVisible()
  return asked
}

const lead = (name: string) => screen.getByRole("heading", { name, level: 2 })

test("they are drawn when they come, and nothing is asked", async () => {
  let come: (first: FirstLeads) => void = () => {}
  const asked = await tab(new Promise((done) => (come = done)))
  await expect.element(lead("From the page")).not.toBeInTheDocument()
  come(firstOf("From the page"))
  await expect.element(lead("From the page")).toBeVisible()
  expect(asked).toEqual([])
})

test("our server had none: the list asks", async () => {
  const asked = await tab(Promise.resolve(undefined))
  await expect.element(lead("From the API")).toBeVisible()
  expect(asked.toSorted()).toEqual(["list", "overview"])
})

test("the connection broke before they came: the list asks", async () => {
  await tab(new Promise(() => {}), 50)
  await expect.element(lead("From the API")).toBeVisible()
})

test("left before they came: their script, still to come, keeps no taps", async () => {
  await tab(new Promise(() => {}))
  // The list of the test before has just gone too.
  delete (window as TapHost).driftnetTaps
  render(<p>Today</p>)
  await expect.element(screen.getByText("Today")).toBeVisible()
  expect("driftnetTaps" in window).toBe(true)
})
