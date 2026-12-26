import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router"
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vite-plus/test"
import { commands, page as screen } from "vite-plus/test/browser"
import {
  axeBoth,
  finished,
  inTheme,
  render,
  wallpaperReady,
  worstContrast,
} from "#test/browser/harness.ts"
import type { Id } from "#/lib/ids.ts"
import type { LeadRow, LeadStatus, LeadView } from "../../contract.ts"
import LeadList from "./lead-list.tsx"
import { type callApi, leadsPage } from "./leads-page.ts"
import { VIEWS } from "./words.ts"

// DN-69: how the Leads tab looks, where the focus goes and what the address
// says. What each answer does: leads-page.test.ts.
afterEach(async () => {
  vi.restoreAllMocks()
  await commands.emulateMedia({ reducedMotion: "no-preference" })
  delete document.documentElement.dataset.surfaces
  await inTheme("light")
})
beforeEach(() => screen.viewport(400, 1600))

const NOW = Date.now()
const HOUR = 60 * 60_000
const ago = (hours: number) => new Date(NOW - hours * HOUR)
const lead = (
  nth: number,
  name: string,
  { status = "new" as LeadStatus, ...more }: Partial<LeadRow> = {}
): LeadRow => ({
  leadId:
    `01a2a9f0-d8a4-7fff-97b6-${String(nth).padStart(12, "0")}` as Id<"Lead">,
  kind: "business",
  name,
  website: `https://${name.toLowerCase().replaceAll(" ", "-")}.example/`,
  status,
  lastSeenAt: ago(nth),
  createdAt: ago(nth),
  version: 1,
  newest: {
    sourceName: "The map",
    line: `${name} takes orders by phone only.`,
  },
  hasQuestion: false,
  leavesAt: null,
  ...more,
})
const EVERY_KIND = [
  lead(1, "Larkhaven Bakery"),
  lead(2, "Jordan Sample", {
    kind: "person",
    website: null,
    hasQuestion: true,
  }),
  lead(3, "Driftwood Joinery", { leavesAt: new Date(NOW + 5 * 24 * HOUR) }),
  lead(4, "Example Studio Ltd", {
    newest: { sourceName: "The board", line: null },
  }),
  lead(5, "Saltmarsh Books", { status: "saved" }),
  lead(6, "Harbour Lark", { status: "contacted" }),
  lead(7, "Lantern Yoga", { status: "talking" }),
  lead(8, "Quillbrook Ceramics", { status: "won" }),
  lead(9, "Tin Roof Cycles", { status: "lost" }),
  lead(10, "Old Lark Inn", { status: "dismissed" }),
]
const VIEW_OF: Record<LeadStatus, LeadView> = {
  new: "new",
  saved: "saved",
  contacted: "in-contact",
  talking: "in-contact",
  won: "closed",
  lost: "closed",
  dismissed: "dismissed",
}
const SOURCES = [
  { sourceId: "sources-places.map", name: "The map" },
  { sourceId: "sources-jobs.board", name: "The board" },
]
type Listed = {
  view: LeadView
  search?: string
  sourceId?: string
  cursor?: string
}

/** The tab at an address, and a server with these leads. */
async function leads(rows: LeadRow[], { at = "/leads", words = "" } = {}) {
  const server = { rows, works: true, isSlow: false }
  const inView = (view: LeadView) =>
    server.rows.filter(({ status }) => VIEW_OF[status] === view)
  const ours = {
    lead: {
      overview: async () => ({
        counts: Object.fromEntries(
          VIEWS.map(({ view }) => [view, inView(view).length])
        ),
        sources: SOURCES,
      }),
      list: async ({ view, search = "", sourceId, cursor }: Listed) => {
        const from = SOURCES.find((one) => one.sourceId === sourceId)?.name
        const found = inView(view).filter(
          ({ name, newest }) =>
            name.toLowerCase().includes(search.toLowerCase()) &&
            (!from || newest.sourceName === from)
        )
        const start = Number(cursor ?? 0)
        const end = start + 25
        return {
          items: found.slice(start, end),
          nextCursor: found.length > end ? String(end) : null,
        }
      },
    },
  }
  const api = (async (ask: Parameters<typeof callApi>[0]) => {
    if (server.isSlow) await new Promise(() => {})
    if (!server.works) return { kind: "failed" }
    return { kind: "done", value: await ask(ours as never) }
  }) as typeof callApi
  const page = leadsPage({ api, report: async () => "0193c7d2-made-up" })
  const root = createRootRoute()
  const history = createMemoryHistory({ initialEntries: [at] })
  if (words) history.replace(at, { ...history.location.state, words })
  const router = createRouter({
    history,
    routeTree: root.addChildren([
      createRoute({
        getParentRoute: () => root,
        path: "/leads",
        component: () => (
          <div className="relative flex flex-col gap-3 p-4 pt-24">
            <h1>Leads</h1>
            <LeadList page={page} />
          </div>
        ),
      }),
    ]),
  })
  // Before it is drawn: the harness wants something there at once.
  await router.load()
  const first = render(<RouterProvider router={router} />)
  await expect.element(screen.getByRole("heading", { level: 1 })).toBeVisible()
  return { el: first.parentElement as HTMLElement, server, router, page }
}

const button = (name: string | RegExp) =>
  screen.getByRole("button", { name, exact: true })
const link = (name: string | RegExp) => screen.getByRole("link", { name })
const heading = (name: string) =>
  screen.getByRole("listitem").getByRole("heading", { name, exact: true })
const field = () => screen.getByRole("searchbox")
const list = (name: string) => screen.getByRole("region", { name, exact: true })

/** axe, and contrast on the drawn pixels, by day and by night. */
async function isReadable(el: HTMLElement, name: string) {
  await commands.emulateMedia({ reducedMotion: "reduce" })
  expect(await axeBoth(el)).toEqual({ light: [], dark: [] })
  await wallpaperReady()
  for (const theme of ["light", "dark"] as const) {
    await inTheme(theme)
    await screen.screenshot({
      path: `../../../../../.vitest/leads-${name}-${theme}.png`,
    })
    expect(await worstContrast(el)).toBeGreaterThanOrEqual(4.5)
  }
}

describe("in both themes: axe, and contrast as drawn", () => {
  test("the list", async () => {
    const { el } = await leads(EVERY_KIND)
    await expect.element(heading("Larkhaven Bakery")).toBeVisible()
    await expect.element(screen.getByText("Leaves in 5 days")).toBeVisible()
    await isReadable(el, "list")
  })

  test("narrowed: a source, and words found through every view", async () => {
    const { el } = await leads(EVERY_KIND, {
      at: "/leads?source=sources-places.map",
      words: "lark",
    })
    await expect.element(heading("Larkhaven Bakery")).toBeVisible()
    await field().fill("larki")
    await button("Search everywhere").click()
    await field().fill("lark")
    await expect.element(heading("Old Lark Inn")).toBeVisible()
    await expect
      .element(screen.getByText("In every view · Only from The map"))
      .toBeVisible()
    await isReadable(el, "narrowed")
  })

  test("the sources to choose from", async () => {
    await leads(EVERY_KIND)
    await expect.element(heading("Larkhaven Bakery")).toBeVisible()
    await commands.emulateMedia({ reducedMotion: "reduce" })
    await button("Filter by source").click()
    await expect.element(link("The board")).toBeVisible()
    const sheet = screen.getByRole("dialog").element() as HTMLElement
    await finished(sheet)
    await wallpaperReady()
    for (const theme of ["light", "dark"] as const) {
      await inTheme(theme)
      expect(await worstContrast(sheet)).toBeGreaterThanOrEqual(4.5)
    }
    // axe can't tell what is under glass with a card behind it: so, solid.
    document.documentElement.dataset.surfaces = "solid"
    expect(await axeBoth(sheet)).toEqual({ light: [], dark: [] })
  })

  test("nobody at all: one card, and nothing to search or filter", async () => {
    const { el } = await leads([])
    await expect
      .element(screen.getByRole("heading", { name: "No leads yet" }))
      .toBeVisible()
    await expect.element(field()).not.toBeInTheDocument()
    await isReadable(el, "none")
  })
})

test.each(VIEWS)(
  "nobody in $name says so in its own words",
  async ({ view }) => {
    // Somebody in another one, or the whole tab would be empty.
    const other = lead(1, "Somebody", {
      status: view === "new" ? "won" : "new",
    })
    const { el } = await leads([other], { at: `/leads?view=${view}` })
    const words = {
      new: "All caught up",
      saved: "Nothing saved yet",
      "in-contact": "Nobody yet",
      closed: "Nothing closed yet",
      dismissed: "Nobody dismissed",
    }[view]
    await expect
      .element(screen.getByRole("heading", { name: words }))
      .toBeVisible()
    expect(await axeBoth(el)).toEqual({ light: [], dark: [] })
  }
)

describe("the address", () => {
  test("has the view and the source; New and every source aren't in it", async () => {
    const { router } = await leads(EVERY_KIND)
    const at = () => router.state.location.href
    await expect.element(link("4 New")).toHaveAttribute("aria-current", "page")
    await link("1 Saved").click()
    await expect.element(heading("Saltmarsh Books")).toBeVisible()
    expect(at()).toBe("/leads?view=saved")
    await expect.element(link("4 New")).not.toHaveAttribute("aria-current")
    await expect
      .element(link("1 Saved"))
      .toHaveAttribute("aria-current", "page")
    await button("Filter by source").click()
    await link("The board").click()
    await expect
      .element(screen.getByText("Nobody in Saved came from “The board”."))
      .toBeVisible()
    expect(at()).toBe("/leads?view=saved&source=sources-jobs.board")
    await expect.element(button("Filter: The board")).toBeVisible()
    await link("Clear filter").click()
    await expect.element(list("Saved")).toHaveFocus()
    await link("4 New").click()
    await expect.element(heading("Larkhaven Bakery")).toBeVisible()
    expect(at()).toBe("/leads")
    router.history.back()
    await expect.element(heading("Saltmarsh Books")).toBeVisible()
  })

  test("written by hand, with nothing that exists, is New", async () => {
    await leads(EVERY_KIND, { at: "/leads?view=nope&source=<b>" })
    await expect.element(heading("Larkhaven Bakery")).toBeVisible()
    await expect.element(link("4 New")).toHaveAttribute("aria-current", "page")
  })

  test("never has the words of a search: its history entry does", async () => {
    const { router } = await leads(EVERY_KIND)
    await field().fill("lark")
    await expect.element(heading("Jordan Sample")).not.toBeInTheDocument()
    await expect.element(heading("Larkhaven Bakery")).toBeVisible()
    await vi.waitFor(() =>
      expect(router.state.location.state.words).toBe("lark")
    )
    expect(router.state.location.href).toBe("/leads")
    // They go along to another view, and come back with Back.
    await link("2 In contact").click()
    await expect.element(heading("Harbour Lark")).toBeVisible()
    await expect.element(heading("Lantern Yoga")).not.toBeInTheDocument()
    await field().fill("")
    await expect.element(heading("Lantern Yoga")).toBeVisible()
    router.history.back()
    await expect.element(field()).toHaveValue("lark")
    await expect.element(heading("Larkhaven Bakery")).toBeVisible()
  })
})

test("the view you are in, tapped again: no new entry, and it alone", async () => {
  const { router } = await leads(EVERY_KIND, { words: "lark" })
  await expect.element(heading("Larkhaven Bakery")).toBeVisible()
  await field().fill("inn")
  await button("Search everywhere").click()
  await expect.element(heading("Old Lark Inn")).toBeVisible()
  const { length } = router.history
  await link("4 New").click()
  await expect
    .element(screen.getByText("No name or website in New has “inn”."))
    .toBeVisible()
  expect(router.history.length).toBe(length)
})

describe("the focus", () => {
  test("stays in the field when the search is cleared", async () => {
    await leads(EVERY_KIND, { words: "nobody" })
    await expect.element(field()).toHaveValue("nobody")
    await expect
      .element(screen.getByRole("status").getByText("Nothing found"))
      .toBeInTheDocument()
    await button("Clear the search").first().click()
    await expect.element(field()).toHaveFocus()
    await expect.element(field()).toHaveValue("")
  })

  test("is on the list after a search through every view", async () => {
    await leads(EVERY_KIND, { words: "quill" })
    await button("Search everywhere").click()
    await expect.element(list("Every view")).toHaveFocus()
    await expect.element(heading("Quillbrook Ceramics")).toBeVisible()
    await expect
      .element(screen.getByRole("status").getByText("1 found"))
      .toBeInTheDocument()
  })

  test("a list that didn't come, and then did", async () => {
    const { server, page } = await leads(EVERY_KIND)
    await expect.element(heading("Larkhaven Bakery")).toBeVisible()
    server.works = false
    await link("1 Saved").click()
    await expect.element(screen.getByRole("alert")).toBeVisible()
    await expect.element(screen.getByText("0193c7d2-made-up")).toBeVisible()
    await button("Try again").click()
    await expect.element(button("Try again")).toHaveFocus()
    server.works = true
    await button("Try again").click()
    await expect.element(list("Saved")).toHaveFocus()
    await expect.element(heading("Saltmarsh Books")).toBeVisible()
    expect(page.state().failed).toBeNull()
  })
})

test("older ones come by themselves as the end comes near", async () => {
  const rows = Array.from({ length: 60 }, (_, nth) => lead(nth, `Lead ${nth}`))
  await screen.viewport(400, 700)
  await leads(rows)
  await expect.element(heading("Lead 24")).toBeInTheDocument()
  await expect.element(heading("Lead 25")).not.toBeInTheDocument()
  for (const last of ["Lead 24", "Lead 49", "Lead 59"]) {
    await expect.element(heading(last)).toBeInTheDocument()
    heading(last).element().scrollIntoView()
  }
  await expect.element(screen.getByText("That’s all 60")).toBeVisible()
})

test("older ones that don't come: said, and asked for again", async () => {
  const rows = Array.from({ length: 30 }, (_, nth) => lead(nth, `Lead ${nth}`))
  await screen.viewport(400, 700)
  const { server } = await leads(rows)
  await expect.element(heading("Lead 24")).toBeInTheDocument()
  server.works = false
  heading("Lead 24").element().scrollIntoView()
  await expect
    .element(screen.getByText("Older ones didn’t load."))
    .toBeVisible()
  server.works = true
  await button("Try again").click()
  await expect.element(screen.getByText("That’s all 30")).toBeInTheDocument()
  expect(document.activeElement?.textContent).toContain("Lead 25")
})

test("new ones wait over the list, and the focus goes to it", async () => {
  await screen.viewport(400, 700)
  const { server } = await leads(EVERY_KIND.slice(0, 4))
  await expect.element(heading("Larkhaven Bakery")).toBeVisible()
  document.body.style.minHeight = "3000px"
  window.scrollTo({ top: 200, behavior: "instant" })
  server.rows = [lead(0, "Fresh Paint"), ...server.rows]
  document.dispatchEvent(new Event("visibilitychange"))
  await expect.element(button("1 new · Show")).toBeVisible()
  await expect.element(heading("Fresh Paint")).not.toBeInTheDocument()
  await button("1 new · Show").click()
  await expect.element(heading("Fresh Paint")).toBeVisible()
  await expect.element(list("New")).toHaveFocus()
  await vi.waitFor(() => expect(window.scrollY).toBe(0))
  document.body.style.minHeight = ""
})

test("a wide window shows all of the one you point at, beside the list", async () => {
  await screen.viewport(1280, 900)
  await leads(EVERY_KIND)
  const beside = screen.getByRole("complementary", { name: "Beside the list" })
  await expect
    .element(beside.getByRole("heading", { name: "Larkhaven Bakery" }))
    .toBeVisible()
  await heading("Driftwood Joinery").hover()
  await expect
    .element(beside.getByRole("heading", { name: "Driftwood Joinery" }))
    .toBeVisible()
})

test("a link from a stranger that no browser may open is none", async () => {
  await leads([lead(1, "Somebody", { website: "javascript:alert(1)" })])
  await expect.element(heading("Somebody")).toBeVisible()
  await expect
    .element(screen.getByRole("listitem").getByRole("link", { name: /alert/ }))
    .not.toBeInTheDocument()
})

test("at 320px, with long words, nothing sticks out, and 44px to tap", async () => {
  await screen.viewport(320, 1600)
  const long = "Averyveryverylongbusinessnamewithoutspaces"
  const { el } = await leads([
    lead(1, long, { newest: { sourceName: long, line: long.repeat(4) } }),
    ...EVERY_KIND.slice(1, 4),
  ])
  await expect.element(heading(long)).toBeVisible()
  expect(document.documentElement.scrollWidth).toBe(320)
  const tooSmall: string[] = []
  for (const one of el.querySelectorAll("a, button")) {
    const { width, height } = one.getBoundingClientRect()
    if (width === 0) continue
    if (Math.min(width, height) < 44) tooSmall.push(one.textContent)
  }
  expect(tooSmall).toEqual([])
})
