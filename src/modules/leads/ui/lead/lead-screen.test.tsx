import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router"
import { renderToString } from "react-dom/server"
import { beforeAll, expect, test } from "vite-plus/test"
import { aLeadPage, anEvent, aSighting, NOW } from "#test/support/a-lead.ts"
import {
  leadPage,
  type LeadPageState,
  NAME,
  SIGHTINGS,
  TRY_AGAIN,
} from "./lead-page.ts"
import {
  LeadScreen,
  leftoverFrom,
  loadProfile,
  moveFocus,
} from "./lead-screen.tsx"

// DN-73: what each state of a lead's page draws, without a browser.
const LEAD = aLeadPage()

// It comes after the page: the first drawing asks for it.
beforeAll(async () => {
  await screen({ lead: LEAD })
  await loadProfile()
})

/** Without React's marks between two pieces of text. */
async function screen(next: Partial<LeadPageState>) {
  const page = leadPage({ leadId: "1" })
  const state = { ...page.state(), at: NOW, ...next }
  const root = createRootRoute()
  const router = createRouter({
    history: createMemoryHistory({ initialEntries: ["/leads/1"] }),
    routeTree: root.addChildren([
      createRoute({
        getParentRoute: () => root,
        path: "/leads/$leadId",
        component: () => (
          <LeadScreen leadId="1" page={{ ...page, state: () => state }} />
        ),
      }),
    ]),
  })
  await router.load()
  const html = renderToString(<RouterProvider router={router} />)
  return html.replaceAll("<!-- -->", "")
}

test("on the server: that it loads, and the way back to the leads", async () => {
  const html = await screen({})
  expect(html).toContain("Loading the lead")
  expect(html).toContain('aria-label="Back to Leads"')
  expect(html).toContain(">Lead</h1>")
})

const list = <T,>(...items: T[]) => ({
  items,
  nextCursor: null,
  more: "idle" as const,
})

test("the lead: who, what was found, what happened", async () => {
  const html = await screen({
    lead: LEAD,
    sightings: list(aSighting()),
    events: list(anEvent()),
  })
  expect(html).toContain(">Larkhaven Bakery</h1>")
  expect(html).toContain(
    "A bakery in Larkhaven, seen on the map, last 3 h ago."
  )
  expect(html).toContain('href="https://larkhaven.example/"')
  expect(html).toContain("Where they were seen")
  expect(html).toContain("2 Quay Street · Larkhaven")
  expect(html).toContain("Saved")
  expect(html).not.toContain("Loading the lead")
  expect(html).not.toContain("In contact since")
})

test("all that a source can say of them, once each", async () => {
  const profile = { network: "forum", account: "jordan", url: "javascript:x" }
  const found = aSighting({
    email: "owner@example.com",
    profile,
    facts: { type: "place", phone: "555 0100" },
  })
  const sightings = { items: [found, found], nextCursor: null }
  const lead = aLeadPage({
    kind: "person",
    website: null,
    contactedAt: new Date(NOW - 20 * 24 * 60 * 60_000),
    sightings,
  })
  const html = await screen({ lead })
  const often = (words: string) => html.split(words).length - 1
  expect({
    site: often("No website yet"),
    email: often("owner@example.com"),
    account: often("jordan"),
    phone: often("555 0100"),
    contact: often("In contact since 26 May"),
    script: often("javascript:"),
  }).toEqual({
    site: 1,
    email: 1,
    account: 1,
    phone: 1,
    contact: 1,
    script: 0,
  })
})

test("more places than one: the newest address, and how many more", async () => {
  const at = (nth: number) =>
    aSighting({
      sightingId: `s${nth}` as never,
      facts: { type: "place", address: `${nth} Quay Street` },
    })
  const sightings = { items: [at(3), at(2), at(2), at(1)], nextCursor: null }
  const html = await screen({ lead: aLeadPage({ sightings }) })
  expect(html).toContain("3 Quay Street, and 2 more places")
})

test("never one place's address beside the phone of another", async () => {
  const at = (nth: number, more: object) =>
    aSighting({
      sightingId: `s${nth}` as never,
      facts: { type: "place", ...more },
    })
  const items = [
    at(1, { phone: "555 0101" }),
    at(2, { address: "2 Quay Street" }),
    at(3, { address: "3 Quay Street", phone: "555 0103" }),
  ]
  const sightings = { items, nextCursor: null }
  const html = await screen({ lead: aLeadPage({ sightings }) })
  expect(html).toContain("2 Quay Street, and 1 more place")
  expect(html).not.toContain("555")
})

test("a name that the top bar cuts is whole in the page", async () => {
  const name = "Larkhaven Harbour Boat Builders and Sail Makers"
  const html = await screen({ lead: aLeadPage({ name }) })
  expect(html.split(name).length - 1).toBeGreaterThan(2)
})

test("strangers' text is text, whatever they write", async () => {
  const bad = "<img src=x onerror=alert(1)><script>alert(1)</script>"
  const one = aSighting({
    title: bad,
    text: bad,
    url: "javascript:alert(1)",
    sourceName: "The board",
    facts: { type: "launch", tagline: bad },
  })
  const html = await screen({
    lead: aLeadPage({ name: bad, website: "javascript:alert(1)" }),
    sightings: list(one),
    events: list(anEvent({ title: bad, detail: bad, url: "//x.example" })),
  })
  expect(html).not.toMatch(/<img|<script>alert|javascript:|x\.example/)
  expect(html).toContain("&lt;script&gt;")
})

test("an old address says which lead it was", async () => {
  const old = {
    leadId: "1" as never,
    name: "Larkhaven Cafe",
    joinedAt: new Date(NOW - 3 * 24 * 60 * 60_000),
  }
  const lead = aLeadPage({ leadId: "2" as never, joined: [old] })
  const html = await screen({ lead })
  expect(html).toContain("Larkhaven Cafe is part of this lead")
  expect(html).toContain("The two were joined 3 days ago.")
  const read = await screen({ lead, isOldRead: true })
  expect(read).not.toContain("is part of this lead")
})

test("a history that didn't come can be asked for again", async () => {
  const events = { items: null, nextCursor: null, more: "failed" as const }
  const html = await screen({ lead: LEAD, events })
  expect(html).toContain("That didn’t load.")
  expect(html).toContain("Try again")
  expect(await screen({ lead: LEAD, events: list() })).toContain(
    "Nothing happened yet."
  )
})

test("without a connection: older ones and a missing part say why", async () => {
  const older = { ...list(anEvent(), anEvent()), nextCursor: "more" }
  const html = await screen({ lead: LEAD, events: older, offline: true })
  // Once, and what is off is described by it.
  expect(
    html.match(/<p id="offline-why"[^>]*>Changes here need/g)
  ).toHaveLength(1)
  expect(html).toContain("Older ones need a connection.")
  expect(html).not.toContain("Show older")
  const none = { items: null, nextCursor: null, more: "failed" as const }
  const missing = await screen({ lead: LEAD, events: none, offline: true })
  expect(missing).toContain("This needs a connection.")
  expect(missing).not.toContain("Try again")
})

test("added by hand: nobody wrote that, and what comes next is said", async () => {
  const byHand = aSighting({
    sourceName: "Added by hand",
    facts: { type: "by-hand" },
  })
  const sightings = { items: [byHand], nextCursor: null }
  const bare = aLeadPage({ website: null, category: null, sightings })
  const html = await screen({ lead: bare, sightings: list(byHand) })
  expect(html).toContain("Nothing else is known yet.")
  expect(html).toContain("Nothing yet. A website lets Driftnet find more.")
  expect(html).toContain("What they wrote")
  expect(html).not.toContain("Nothing written.")
  const lead = { ...bare, website: "https://larkhaven.example/" }
  const withSite = await screen({ lead, sightings: list(byHand) })
  expect(withSite).not.toContain("Nothing else is known yet.")
  expect(withSite).not.toContain("A website lets Driftnet find more.")
  // What you did write stands there.
  const said = await screen({
    lead,
    sightings: list({ ...byHand, text: "Met at the market." }),
  })
  expect(said).toContain("Met at the market.")
})

test("older ones wait folded, and a page of ours leads on", async () => {
  const events = {
    ...list(
      anEvent({ url: "/more/costs" }),
      anEvent({ eventId: "e2" as never, title: "Contacted" })
    ),
    nextCursor: "more",
    more: "busy" as const,
  }
  const html = await screen({ lead: LEAD, events })
  expect(html).toMatch(/aria-expanded="false"[^>]*>History<span[^>]*>2\+/)
  expect(html).toContain('href="/more/costs"')
  expect(html).toContain('aria-label="Loading"')
})

test("a long post opens whole, one without words says so", async () => {
  const long = aSighting({ text: "a".repeat(7320), facts: { type: "post" } })
  const html = await screen({ lead: LEAD, sightings: list(long) })
  expect(html).toContain("Show all 7,320 characters")
  const bare = aSighting({ facts: { type: "post" }, url: "https://x.example/" })
  const nothing = await screen({ lead: LEAD, sightings: list(bare) })
  expect(nothing).toContain("Nothing written.")
  expect(nothing).toContain("on The map, opens in a new tab")
})

test("gone: why, and two ways on", async () => {
  const html = await screen({ isGone: true })
  expect(html).toContain("This lead is gone")
  expect(html).toContain("Back to the leads")
  expect(html).toContain("Add a lead")
})

test("it didn't load: said at once, with the number to find it by", async () => {
  const html = await screen({ failed: { id: "0193c7d2" } })
  expect(html).toContain('role="alert"')
  expect(html).toContain("The lead didn’t load")
  expect(html).toContain("0193c7d2")
  expect(html).toContain("Try again")
})

test("without a connection: that it comes by itself", async () => {
  const html = await screen({ failed: { id: null }, offline: true })
  expect(html).toContain("It comes by itself when it’s back.")
})

test("one post to show, and more on our server: they can be asked for", async () => {
  const html = await screen({
    lead: LEAD,
    sightings: { ...list(aSighting()), nextCursor: "older" },
  })
  expect(html).toContain('Show older<span class="sr-only"> in ')
})

test("nothing to show on the first page, but there is more: the same", async () => {
  const byHand = aSighting({ facts: { type: "by-hand" } })
  const html = await screen({
    lead: LEAD,
    sightings: { ...list(byHand), nextCursor: "older" },
  })
  expect(html).toContain('Show older<span class="sr-only"> in ')
})

test.each([
  ["older ones came, and nobody has it", SIGHTINGS, "body", true],
  ["older ones came, and you are in the history", SIGHTINGS, "history", false],
  ["older ones came, and you are on the name", SIGHTINGS, NAME, false],
  ["it failed again, and it waits on the name", TRY_AGAIN, NAME, true],
  ["it failed again, and you went on", TRY_AGAIN, "history", false],
  ["you tapped OK or Try again", NAME, "history", true],
])("the focus: %s", (_, field, has, moves) => {
  const body = { id: "body" }
  const got: unknown[] = []
  const page = {
    body,
    activeElement: has === "body" ? body : { id: has },
    getElementById: (id: string) => ({
      focus: (how?: FocusOptions) => void got.push([id, how?.preventScroll]),
    }),
  }
  moveFocus({ field }, page as never)
  // You may have scrolled on, while they came.
  expect(got).toEqual(moves ? [[field, field === SIGHTINGS]] : [])
})

test("the file with your words can't be loaded: that it is gone still stands", async () => {
  const { default: Nothing } = await leftoverFrom(Promise.reject(new Error()))
  expect(renderToString(<Nothing page={leadPage({ leadId: "1" })} />)).toBe("")
})
