import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router"
import { renderToString } from "react-dom/server"
import { expect, test } from "vite-plus/test"
import { TABS } from "./places.ts"
import { TabScreen } from "./screen.tsx"
import { tabsBeside } from "./swipe.ts"
import { hands, TabBeside, TabSwipe } from "./tab-swipe.tsx"

const [, LEADS] = TABS

test("a tab beside is fetched as it shows, and opened as the tab bar does", async () => {
  const calls: unknown[] = []
  const call =
    (name: string) =>
    (...how: unknown[]) => {
      calls.push([name, ...how])
      return Promise.resolve(undefined)
    }
  const { show, open } = hands(
    {
      navigate: call("navigate"),
      preloadRoute: call("preload"),
      routesByPath: {},
    },
    (tab) => calls.push(["beside", tab?.name])
  )
  show(LEADS)
  await open(LEADS)
  show()
  expect(calls).toEqual([
    ["beside", "Leads"],
    ["preload", { to: "/leads" }],
    ["navigate", { to: "/leads", state: { tab: true } }],
    ["beside", undefined],
  ])
})

test("a tab whose code isn't here shows once it is, if still wanted", async () => {
  const [TODAY] = TABS
  const shown: (string | undefined)[] = []
  /** A screen as the router makes it: `preload` is there until its code is. */
  const later = () => {
    let arrive = () => {}
    let asked = 0
    const screen: { preload?: (() => Promise<void>) | undefined } = {
      preload: () => {
        asked += 1
        return new Promise((done) => (arrive = done))
      },
    }
    return {
      asked: () => asked,
      options: { component: screen },
      arrives: async (how: "in full" | "broken") => {
        if (how === "in full") screen.preload = undefined
        arrive()
        await Promise.resolve()
      },
    }
  }
  const today = later()
  const leads = later()
  const { fetch, show } = hands(
    {
      navigate: () => Promise.resolve(),
      preloadRoute: () => Promise.resolve(undefined),
      routesByPath: { "/": today, "/leads": leads } as never,
    },
    (tab) => shown.push(tab?.name)
  )
  // A finger came down: asked for, and not drawn.
  fetch(LEADS)
  expect(leads.asked()).toBe(1)
  expect(shown).toEqual([])
  show(LEADS)
  // Lost on its way: drawing it would load the app anew (the router's).
  await leads.arrives("broken")
  expect(shown).toEqual([undefined])
  show(LEADS)
  await leads.arrives("in full")
  expect(shown).toEqual([undefined, undefined, "Leads"])
  // Here already: nothing to get.
  fetch(LEADS)
  expect(leads.asked()).toBe(3)
  // The finger turned round before it came.
  show(TODAY)
  show(LEADS)
  await today.arrives("in full")
  expect(shown.slice(3)).toEqual([undefined, "Leads"])
})

test("beside a tab are one or two others, beside another page none", () => {
  const names = (path: string) => tabsBeside(path).map(({ name }) => name)
  expect(names("/")).toEqual(["Leads"])
  expect(names("/leads")).toEqual(["Today", "Approve"])
  expect(names("/deals")).toEqual(["Inbox"])
  expect(names("/more/jobs")).toEqual([])
})

/** The server's HTML of `what`, in an app whose Leads has this screen. */
async function html(what: React.ReactNode, screen?: () => React.ReactNode) {
  const root = createRootRoute({ component: () => what })
  const leads = createRoute({
    getParentRoute: () => root,
    path: "/leads",
    component: screen,
  })
  const router = createRouter({
    routeTree: root.addChildren([leads]),
    history: createMemoryHistory({ initialEntries: ["/leads"] }),
    isServer: true,
  })
  await router.load()
  return renderToString(<RouterProvider router={router} />)
}

test("it shows the tab's own screen, without the ids of the page itself", async () => {
  const beside = await html(<TabBeside tab={LEADS} />, () => (
    <TabScreen name="Leads">No leads yet</TabScreen>
  ))
  expect(beside).toContain("No leads yet")
  expect(beside).toMatch(/<h1 class="sr-only">Leads<\/h1>/)
  expect(beside).not.toMatch(/\sid=/)
  // A route without a screen of its own: nothing to show.
  expect(await html(<TabBeside tab={LEADS} />)).not.toContain("<main")
})

test("until a finger swipes there is an empty layer that is no one's stop", async () => {
  const layer = await html(<TabSwipe />)
  expect(layer).toMatch(
    /<div data-slot="beside" inert="" aria-hidden="true" hidden="" class="[^"]+"><\/div>/
  )
})
