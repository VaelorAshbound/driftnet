import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router"
import { afterEach, beforeEach, expect, test } from "vite-plus/test"
import { commands, page as screen, userEvent } from "vite-plus/test/browser"
import {
  axeBoth,
  inTheme,
  render,
  wallpaperReady,
  worstContrast,
} from "#test/browser/harness.ts"
import { aLeadPage, anEvent, aSighting, NOW } from "#test/support/a-lead.ts"
import { leadPage, type LeadPageState } from "./lead-page.ts"
import { LeadScreen } from "./lead-screen.tsx"
import { Profile } from "./profile.tsx"

// DN-73: how a lead's page looks, and what unfolds. What each answer does:
// lead-page.test.ts; what each state says: lead-screen.test.tsx.
beforeEach(() => screen.viewport(400, 1400))
afterEach(async () => {
  await commands.emulateMedia({ reducedMotion: "no-preference" })
  await inTheme("light")
})

const DAY = 24 * 60 * 60_000
const POST = {
  sourceId: "sources-jobs.board",
  sourceName: "The board",
  url: "https://board.example/1",
  facts: { type: "job", work: "contract", isRemote: true },
} as const
const FOUND = [
  aSighting({
    ...POST,
    title: "Our order form loses orders",
    text: "People call us to ask.\n\nWho can fix it?",
  }),
  aSighting({ sightingId: "s2" as never }),
  aSighting({
    ...POST,
    sightingId: "s3" as never,
    text: "We bake at night. ".repeat(60),
  }),
]
const HAPPENED = [
  anEvent({ url: "/more/costs", detail: "Two pages, 71 of 100." }),
  anEvent({ eventId: "e2" as never, title: "Contacted" }),
]
const LEAD = aLeadPage({
  status: "contacted",
  contactedAt: new Date(NOW - 20 * DAY),
  sightings: { items: FOUND, nextCursor: null },
  joined: [
    {
      leadId: "2" as never,
      name: "Larkhaven Cafe",
      joinedAt: new Date(NOW - 3 * DAY),
    },
  ],
})
const list = <T,>(items: T[], nextCursor: string | null = null) => ({
  items,
  nextCursor,
  more: "idle" as const,
})

async function lead(
  next: Partial<LeadPageState> = {},
  asked = "1",
  leadName = "",
  isWhole = false
) {
  const page = leadPage({ leadId: asked })
  const asks: string[] = []
  let state = {
    ...page.state(),
    lead: LEAD,
    sightings: list(FOUND),
    events: list(HAPPENED, "older"),
    at: NOW,
    ...next,
  }
  let tell = () => {}
  const mine = {
    ...page,
    watch: () => () => {},
    state: () => state,
    subscribe: (hear: () => void) => {
      tell = hear
      return () => undefined
    },
    on: {
      ...page.on,
      olderSightings: () => void asks.push("sightings"),
      olderEvents: () => void asks.push("events"),
      oldRead: () => change({ isOldRead: true }),
    },
  }
  const root = createRootRoute()
  const at = (path: string, component: () => React.ReactNode) =>
    createRoute({ getParentRoute: () => root, path, component })
  const router = createRouter({
    history: createMemoryHistory({ initialEntries: [`/leads/${asked}`] }),
    routeTree: root.addChildren([
      at("/leads", () => <h1>Leads</h1>),
      at("/leads/$leadId", () =>
        // The harness has a <main> of its own: only what a lead fills.
        state.lead && !isWhole ? (
          <div className="relative flex max-w-150 flex-col gap-3 p-4">
            <h1 className="wrap-anywhere">{state.lead.name}</h1>
            <Profile
              lead={state.lead}
              asked={asked}
              page={mine}
              state={state}
            />
          </div>
        ) : (
          <LeadScreen leadId={asked} page={mine} />
        )
      ),
    ]),
  })
  if (leadName) router.history.replace(`/leads/${asked}`, { leadName } as never)
  await router.load()
  const first = render(<RouterProvider router={router} />)
  await expect.element(screen.getByRole("heading", { level: 1 })).toBeVisible()
  const change = (to: Partial<LeadPageState>) => {
    state = { ...state, ...to }
    tell()
  }
  return { el: first.parentElement as HTMLElement, asks, router, change }
}

const part = (name: string | RegExp) => screen.getByRole("button", { name })

test.each([
  ["a phone", 400, 2400],
  ["a wide window", 1400, 1800],
])("on %s, in both themes: axe, and contrast as drawn", async (on, ...size) => {
  await screen.viewport(...size)
  await commands.emulateMedia({ reducedMotion: "reduce" })
  const { el } = await lead({}, "2")
  if (on === "a phone") {
    await userEvent.click(part(/^What they wrote/))
    await userEvent.click(part(/^History/))
  }
  await expect.element(screen.getByText("Contacted").last()).toBeVisible()
  expect(await axeBoth(el)).toEqual({ light: [], dark: [] })
  await wallpaperReady()
  for (const theme of ["light", "dark"] as const) {
    await inTheme(theme)
    await screen.screenshot({
      path: `../../../../../.vitest/lead-${size[0]}-${theme}.png`,
    })
    expect(await worstContrast(el)).toBeGreaterThanOrEqual(4.5)
  }
})

test("at 320px, with long words, nothing sticks out, and 44px to tap", async () => {
  await screen.viewport(320, 1400)
  const long = "Larkhavenharbourboatbuildersandsailmakers".repeat(3)
  const found = aSighting({ ...POST, title: long, text: long })
  const { el } = await lead({
    lead: aLeadPage({ name: long, website: `https://${long}.example/` }),
    sightings: list([found, ...FOUND]),
  })
  await userEvent.click(part(/^What they wrote/))
  const wide = [...el.querySelectorAll("*")]
    .filter((one) => one.getBoundingClientRect().right > 320)
    .map((one) => `${one.tagName} ${one.className}`)
  expect(wide).toEqual([])
  expect(document.documentElement.scrollWidth).toBe(320)
  const small = [...el.querySelectorAll("a, button")]
    .filter((one) => {
      const { width, height } = one.getBoundingClientRect()
      return width > 0 && (height < 43.5 || width < 43.5)
    })
    .map((one) => one.textContent)
  expect(small).toEqual([])
})

test("the newest is there, the older ones unfold, and more are asked for", async () => {
  const { asks } = await lead()
  const contacted = screen.getByText("Contacted", { exact: true }).last()
  const history = part(/^History/)
  await expect.element(history).toHaveAttribute("aria-expanded", "false")
  expect(contacted.element().closest("[inert]")).not.toBeNull()
  await userEvent.click(history)
  await expect.element(history).toHaveAttribute("aria-expanded", "true")
  expect(contacted.element().closest("[inert]")).toBeNull()
  await userEvent.click(part("Show older in History"))
  expect(asks).toEqual(["events"])
})

test("a long post opens whole, and closes again", async () => {
  await lead({ sightings: list([FOUND[2] as never]) })
  const whole = part("Show all 1,080 characters")
  await userEvent.click(whole)
  await userEvent.click(part("Show less"))
  await expect.element(whole).toHaveAttribute("aria-expanded", "false")
})

test("an old address says so, until you have read it", async () => {
  await lead({}, "2", "", true)
  const said = screen.getByRole("heading", { name: /^Larkhaven Cafe is part/ })
  await expect.element(said).toBeVisible()
  await userEvent.click(part("OK"))
  await expect.element(said).not.toBeInTheDocument()
})

test("from the list: its name at once, while the rest is on its way", async () => {
  await lead({ lead: null }, "1", "Driftwood Joinery")
  const name = screen.getByRole("heading", { level: 1 })
  await expect.element(name).toHaveTextContent("Driftwood Joinery")
  await expect.element(screen.getByText("Loading the lead")).toBeInTheDocument()
})

test("a name that is gone isn't shown", async () => {
  await lead({ lead: null, isGone: true }, "1", "Driftwood Joinery")
  const name = screen.getByRole("heading", { level: 1 })
  await expect.element(name).toHaveTextContent("Lead")
})

test("what strangers wrote changes nothing on the page", async () => {
  const evil = `<img src=x onerror="document.title='bad'"><script>document.title='bad'</script>\u202e<b>x`
  document.title = "good"
  const found = aSighting({
    title: evil,
    text: evil,
    sourceName: evil,
    url: "javascript:document.title='bad'",
    profile: { network: evil, account: evil, url: "data:text/html,x" },
    facts: { type: "place", address: evil, phone: evil },
  })
  const { el } = await lead({
    lead: aLeadPage({
      name: evil,
      website: null,
      sightings: { items: [found], nextCursor: null },
    }),
    sightings: list([found]),
    events: list([
      anEvent({ title: evil, detail: evil, url: "//evil.example" }),
    ]),
  })
  expect(el.querySelectorAll("img, script, b")).toHaveLength(0)
  expect(el.querySelectorAll("a")).toHaveLength(0)
  expect(document.title).toBe("good")
})

test("a lead that is gone: back to the list, or the form to add one", async () => {
  const { router } = await lead({ lead: null, isGone: true })
  await userEvent.click(screen.getByRole("link", { name: "Add a lead" }))
  expect(router.history.location.pathname).toBe("/leads")
  const { theSheet } = await import("../add/the-sheet.ts")
  await expect.poll(() => theSheet.state().isOpen).toBe(true)
  theSheet.close()
})

test("the focus has a place when its button is gone", async () => {
  const { change } = await lead({}, "1", "", true)
  const history = screen.getByRole("heading", { name: /^History/ })
  await expect.element(history).toBeVisible()
  change({ focus: { field: "lead-history" } })
  await expect.element(history).toHaveFocus()
  // You went on meanwhile: a late answer leaves you there.
  change({ focus: { field: "s1" } })
  await expect.element(history).toHaveFocus()
  ;(document.activeElement as HTMLElement).blur()
  change({ focus: { field: "s1" } })
  const found = () => document.activeElement?.textContent
  await expect.poll(found).toContain("Our order form")
  change({ focus: { field: "screen-name" } })
  await expect.element(screen.getByRole("heading", { level: 1 })).toHaveFocus()
  const focus = { field: "lead-try-again" }
  change({ lead: null, failed: { id: null }, focus })
  await expect.element(part("Try again")).toHaveFocus()
})
