import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router"
import { renderToString } from "react-dom/server"
import { describe, expect, test, vi } from "vite-plus/test"
import { BesideContext } from "#/components/shell/screen.tsx"
import type { Id } from "#/lib/ids.ts"
import { aLead, NOW } from "#test/support/a-lead.ts"
import type { FirstLeads, LeadRow } from "../../contract.ts"
import LeadList, { type Brought, moveFocus } from "./lead-list.tsx"
import {
  LIST,
  leadsPage,
  type LeadsState,
  SEARCH,
  theLeads,
  TRY_AGAIN,
} from "./leads-page.ts"
import { filterGoes } from "./nothing.tsx"
import { START } from "./state.ts"
import { stayHere, typedBefore } from "./top-row.tsx"
import { WaitingScreen } from "./waiting-list.tsx"

// DN-69: what each state of the Leads tab draws, without a browser. How it
// looks and where the focus goes: lead-list.browser.test.tsx.
const counts = { new: 1, saved: 0, "in-contact": 0, closed: 0, dismissed: 0 }
const overview = {
  counts,
  sources: [{ sourceId: "sources-places.map", name: "The map" }],
}

/** Without React's marks between two pieces of text. */
async function list(
  next: Partial<LeadsState> = {},
  {
    at = "/leads",
    isBeside = false,
    brought,
  }: { at?: string; isBeside?: boolean; brought?: Brought } = {}
) {
  const page = leadsPage()
  const state = { ...page.state(), overview, at: NOW, ...next }
  const root = createRootRoute()
  const router = createRouter({
    history: createMemoryHistory({ initialEntries: [at] }),
    routeTree: root.addChildren([
      createRoute({
        getParentRoute: () => root,
        path: "/leads",
        component: () => (
          <BesideContext value={isBeside}>
            <LeadList
              page={{ ...page, state: () => state }}
              brought={brought}
            />
          </BesideContext>
        ),
      }),
    ]),
  })
  await router.load()
  const html = renderToString(<RouterProvider router={router} />)
  return html.replaceAll("<!-- -->", "")
}

test("on the server: the search and the views, and that it loads", async () => {
  const html = await list({ overview: null })
  expect(html).toContain("Loading leads")
  expect(html).toContain('aria-label="Search by name or website"')
  expect(html).toContain("Dismissed")
  expect(html).toContain('aria-busy="true"')
  expect(html).not.toMatch(/\sstyle=/)
})

describe("on the server, with the leads for this page", () => {
  const first: FirstLeads = {
    view: "new",
    sourceId: "",
    page: { items: [aLead()], nextCursor: null },
    overview,
    at: NOW,
  }

  test("they are in it, and nowhere another request could find them", async () => {
    const html = await list({ overview: null }, { brought: { ready: first } })
    expect(html).toContain("Larkhaven Bakery")
    expect(html).not.toContain("Loading leads")
    expect(theLeads.state()).toBe(START)
  })

  test("they didn't come: it loads, as without", async () => {
    const html = await list({ overview: null }, { brought: {} })
    expect(html).toContain("Loading leads")
  })
})

test("before its code is here there is room for the views", async () => {
  expect(renderToString(<WaitingScreen />)).toContain("h-15")
})

test("and it says that it loads: the leads can take seconds", () => {
  expect(renderToString(<WaitingScreen />)).toMatch(/<output.*Loading leads/)
})

describe("a lead", () => {
  test("beside the list it says when nothing is written about them", async () => {
    const newest = { sourceName: "The map", line: null }
    expect(await list({ rows: [aLead({ newest })] })).toContain(
      "Nothing written about them yet."
    )
  })

  test("the words that were looked for are marked", async () => {
    const html = await list({ rows: [aLead()], words: "haven", typed: "haven" })
    expect(html).toMatch(/Lark<mark[^>]*>haven<\/mark> Bakery/)
    expect(html).toContain("1 found")
    expect(html).toContain('aria-label="Clear the search"')
  })
})

describe("nobody", () => {
  test("at all: one card, and nothing to search", async () => {
    const none = { ...overview, counts: { ...counts, new: 0 } }
    const html = await list({ rows: [], overview: none })
    expect(html).toContain("No leads yet")
    expect(html).not.toContain("<search")
    expect(html).toContain("Add a lead</button>")
    const off = await list({ rows: [], overview: none, offline: true })
    expect(off).toContain('aria-describedby="offline-why"')
    expect(off).toContain("Changes here need a connection.")
  })

  test("here, but there are others", async () => {
    expect(await list({ rows: [] })).toContain("All caught up")
  })

  test("with these words: here, and in any view", async () => {
    const here = await list({ rows: [], words: "oak" })
    expect(here).toContain("No name or website in New has “oak”.")
    expect(here).toContain("Search everywhere")
    const anywhere = await list({ rows: [], words: "oak", isEverywhere: true })
    expect(anywhere).toContain("No name or website in any view has “oak”.")
    expect(anywhere).not.toContain("Search everywhere")
    expect(anywhere).toContain("In every view")
  })

  test("from this source: which one, and the way out", async () => {
    const sourceId = "sources-places.map"
    const html = await list(
      { rows: [], sourceId },
      { at: `/leads?source=${sourceId}` }
    )
    expect(html).toContain("Nobody in New came from “The map”.")
    expect(html).toContain("Only from The map")
    expect(html).toContain('aria-label="Filter: The map"')
    expect(html).toContain('href="/leads"')
  })
})

test("new ones wait over the list, and are said", async () => {
  const second = aLead({ leadId: "2" as Id<"Lead">, name: "Fresh Paint" })
  const html = await list({ rows: [second, aLead()], unseen: 1 })
  expect(html).toContain("1 new · Show")
  expect(html).not.toContain("Fresh Paint")
  const rows = Array<LeadRow>(25).fill(second)
  const held = await list({
    rows: [aLead()],
    held: { rows, end: null, nextCursor: "a" },
  })
  expect(held).toContain("25+ new · Show")
  expect(held).toContain("Larkhaven Bakery")
})

test("a lead can be added from the top row", async () => {
  expect(await list({ rows: [aLead()] })).toContain('aria-label="Add a lead"')
})

describe("it didn't come", () => {
  test("says so, with its id, and keeps the views when they are here", async () => {
    const html = await list({ failed: { id: "0193c7d2" } })
    expect(html).toContain("Leads didn’t load")
    expect(html).toContain("0193c7d2")
    expect(html).toContain("<search")
    expect(await list({ failed: { id: null }, overview: null })).not.toContain(
      "<search"
    )
  })

  test("without a connection: that it comes by itself", async () => {
    expect(await list({ failed: { id: null }, offline: true })).toContain(
      "They need a connection."
    )
  })
})

describe("the address", () => {
  test("of another view: none of the rows of the one before", async () => {
    const html = await list({ rows: [aLead()] }, { at: "/leads?view=saved" })
    expect(html).not.toContain("Larkhaven Bakery")
    expect(html).toContain("Loading leads")
  })

  test("of the tab beside this one is not ours: that shows New", async () => {
    const at = "/leads?view=saved"
    expect(await list({ rows: [aLead()] }, { at, isBeside: true })).toContain(
      "Larkhaven Bakery"
    )
  })
})

test("what was typed before this code was here is asked for", async () => {
  const page = { ...leadsPage(), search: vi.fn<(words: string) => undefined>() }
  typedBefore(page, { value: "oak", defaultValue: "oak" })
  expect(page.search).not.toHaveBeenCalled()
  typedBefore(page, { value: "lark", defaultValue: "" })
  expect(page.search).toHaveBeenCalledWith("lark")
})

test("the view you are in, tapped: you stay, but a new tab is one", async () => {
  const page = leadsPage()
  const onlyHere = vi.fn<() => undefined>()
  const on = { ...page.on, onlyHere }
  const keys = {
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
  }
  const preventDefault = vi.fn<() => void>()
  stayHere({ ...keys, ctrlKey: true, preventDefault }, { ...page, on })
  expect(preventDefault).not.toHaveBeenCalled()
  expect(onlyHere).not.toHaveBeenCalled()
  stayHere({ ...keys, preventDefault }, { ...page, on })
  expect(preventDefault).toHaveBeenCalledOnce()
  expect(onlyHere).toHaveBeenCalledOnce()
})

test("the focus goes to the list without a jump, and into a field", () => {
  const list = { focus: vi.fn<HTMLElement["focus"]>() }
  const field = { focus: vi.fn<HTMLElement["focus"]>() }
  const getElementById = (id: string) =>
    (id === LIST ? list : field) as unknown as HTMLElement
  const body = {} as HTMLElement
  const at = { activeElement: body, body }
  moveFocus(null, { ...at, getElementById })
  expect(field.focus).not.toHaveBeenCalled()
  moveFocus({ field: SEARCH }, { ...at, getElementById })
  expect(field.focus).toHaveBeenCalledOnce()
  moveFocus({ field: LIST }, { ...at, getElementById })
  expect(list.focus).toHaveBeenCalledWith({ preventScroll: true })
})

test("a load that fails takes the focus from nobody who went on", () => {
  const again = { focus: vi.fn<() => void>() }
  const getElementById = () => again as unknown as HTMLElement
  const body = {} as HTMLElement
  const field = {} as HTMLElement
  moveFocus(
    { field: TRY_AGAIN },
    { getElementById, body, activeElement: field }
  )
  expect(again.focus).not.toHaveBeenCalled()
  // What had it is gone: the browser puts it on the page itself.
  moveFocus({ field: TRY_AGAIN }, { getElementById, body, activeElement: body })
  expect(again.focus).toHaveBeenCalledOnce()
})

test("Clear filter in a new tab: the focus stays here", () => {
  const toList = vi.fn<() => undefined>()
  const keys = {
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
  }
  const click = { ...keys, preventDefault: () => {} }
  filterGoes({ ...click, metaKey: true }, { toList })
  expect(toList).not.toHaveBeenCalled()
  filterGoes(click, { toList })
  expect(toList).toHaveBeenCalledOnce()
})
