import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRouter,
} from "@tanstack/react-router"
import { renderToString } from "react-dom/server"
import { describe, expect, test } from "vite-plus/test"
import { Frame } from "./frame.tsx"
import { MoreHub } from "./more-hub.tsx"
import { TABS } from "./places.ts"
import { RefreshHere } from "./refresh-button.tsx"
import { EmptyScreen, PageScreen, TabScreen, screenTitle } from "./screen.tsx"
import { MoreButton } from "./top-bar.tsx"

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
    const page = renderToString(<TabScreen name="Leads">{empty}</TabScreen>)
    // In the box that slides (slide.ts).
    const html = page.slice(page.indexOf("<main"))
    expect(html).toMatch(
      /^<main id="main" tabindex="-1" aria-labelledby="screen-name"/
    )
    expect(html).toMatch(/<h1 id="screen-name" class="sr-only">Leads<\/h1>/)
  })

  test("a page under More shows its name, and focus can go there", async () => {
    const page = await at("/", <PageScreen name="Jobs">{empty}</PageScreen>)
    const html = page.slice(page.indexOf("<main"), page.indexOf("</main>"))
    expect(html).toMatch(
      /^<main id="main" tabindex="-1" aria-labelledby="screen-name"/
    )
    expect(html).toMatch(
      /<h1 id="screen-name" data-screen-name="true" tabindex="-1" class="[^"]+">Jobs<\/h1>/
    )
    expect(html).not.toContain("sr-only")
    // The way back is a real link, before any script runs.
    expect(html).toMatch(/<a aria-label="Back to More"[^>]*href="\/more"/)
  })

  test("the More page leads back to Today, and links every page in its group", async () => {
    const hub = (
      <PageScreen name="More" up={TABS[0]} action={<RefreshHere />}>
        <MoreHub />
      </PageScreen>
    )
    const page = await at("/more", hub)
    const main = page.slice(page.indexOf("<main"), page.indexOf("</main>"))
    const groups = main.split("<section").map((group) => ({
      name: /<h2[^>]*>([^<]+)</.exec(group)?.[1],
      links: [...group.matchAll(/href="([^"]+)"/g)].map((link) => link[1]),
    }))
    expect(groups).toEqual([
      { name: undefined, links: ["/"] },
      {
        name: "Account",
        links: ["/more/settings", "/more/devices", "/more/notifications"],
      },
      { name: "Engine", links: ["/more/jobs", "/more/costs"] },
      { name: "Coming later", links: [] },
    ])
    expect(main).toContain('aria-label="Back to Today"')
    // After the name, so it is the next stop when the page opens.
    expect(main).toMatch(/<h1.*<button[^>]*aria-label="Refresh".*<section/)
  })

  test("Today has a way to More", async () => {
    const page = await at(
      "/",
      <TabScreen name="Today" top={<MoreButton />}>
        {empty}
      </TabScreen>
    )
    expect(page).toMatch(/<main.*<a aria-label="More"[^>]*href="\/more"/)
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
