import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRouter,
} from "@tanstack/react-router"
import { renderToString } from "react-dom/server"
import { describe, expect, test } from "vite-plus/test"
import { Frame } from "./frame.tsx"
import { EmptyScreen, PageScreen, TabScreen, screenTitle } from "./screen.tsx"

/** The server's HTML of a screen in the frame, at an address. */
async function at(path: string, screen: React.ReactNode) {
  const router = createRouter({
    routeTree: createRootRoute({
      component: () => <Frame>{screen}</Frame>,
      notFoundComponent: () => <Frame>{screen}</Frame>,
    }),
    history: createMemoryHistory({ initialEntries: [path] }),
    isServer: true,
  })
  await router.load()
  return renderToString(<RouterProvider router={router} />)
}

const empty = (
  <EmptyScreen icon="•" title="No leads yet">
    They land here after the first search.
  </EmptyScreen>
)

describe("Frame", () => {
  test("skip link, the wide menu, the screen, then the tabs, with no style attribute", async () => {
    const html = await at("/", <TabScreen name="Today">{empty}</TabScreen>)
    // The menu stands left of the screen, the tab bar under it.
    const order = [
      "Skip to content",
      'data-slot="menu"',
      "<main",
      "<h1",
      "<h2>",
      'data-slot="tab-bar"',
    ].map((part) => html.indexOf(part))
    expect(order).toEqual(order.toSorted((a, b) => a - b))
    expect(order[0]).toBeGreaterThan(-1)
    // The strict CSP blocks style attributes in the server's HTML.
    expect(html).not.toMatch(/\sstyle=/)
  })

  test("the tab you're at is current, and only on its own address", async () => {
    const current = (page: string, nav = "tab-bar") =>
      (page.split(`data-slot="${nav}"`)[1]?.split("</nav>")[0] ?? "")
        .split(/(?=<a )/)
        .filter((tag) => tag.includes('aria-current="page"'))
        .map((tag) => /href="([^"]+)"/.exec(tag)?.[1])
    expect(current(await at("/", empty))).toEqual(["/"])
    expect(current(await at("/inbox", empty))).toEqual(["/inbox"])
    expect(current(await at("/more", empty))).toEqual([])
    // A link with a query (a push notification's) is still that screen.
    expect(current(await at("/leads?from=push", empty))).toEqual(["/leads"])
    // The menu lists More's pages too, so it marks them.
    const inMenu = async (path: string) =>
      current(await at(path, empty), "menu")
    expect(await inMenu("/leads?from=push")).toEqual(["/leads"])
    expect(await inMenu("/more/jobs")).toEqual(["/more/jobs"])
    expect(await inMenu("/more")).toEqual([])
  })
})

describe("screens", () => {
  test("a tab's name labels its main, and is hidden", () => {
    const html = renderToString(<TabScreen name="Leads">{empty}</TabScreen>)
    expect(html).toMatch(
      /^<main id="main" tabindex="-1" aria-labelledby="screen-name"/
    )
    expect(html).toMatch(/<h1 id="screen-name" class="sr-only">Leads<\/h1>/)
  })

  test("a page under More shows its name, and focus can go there", () => {
    const html = renderToString(<PageScreen name="Jobs">{empty}</PageScreen>)
    expect(html).toMatch(
      /^<main id="main" tabindex="-1" aria-labelledby="screen-name"/
    )
    expect(html).toMatch(
      /<h1 id="screen-name" data-screen-name="true" tabindex="-1" class="[^"]+">Jobs<\/h1>/
    )
    expect(html).not.toContain("sr-only")
  })

  test("an empty screen has no button unless it's given one", () => {
    expect(renderToString(empty)).not.toContain("empty-content")
    expect(
      renderToString(
        <EmptyScreen icon="•" title="Lost" action={<a href="/">Home</a>}>
          Nothing here.
        </EmptyScreen>
      )
    ).toContain('<a href="/">Home</a>')
  })

  test("a screen's page title", () => {
    expect(screenTitle("Leads")).toEqual({
      meta: [{ title: "Leads · Driftnet" }],
    })
  })
})
