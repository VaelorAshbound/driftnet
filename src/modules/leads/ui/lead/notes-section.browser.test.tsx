import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  RouterProvider,
} from "@tanstack/react-router"
import { useSyncExternalStore } from "react"
import { afterEach, beforeEach, expect, test } from "vite-plus/test"
import { commands, page as screen, userEvent } from "vite-plus/test/browser"
import {
  axeBoth,
  inTheme,
  render,
  wallpaperReady,
  worstContrast,
} from "#test/browser/harness.ts"
import { aLeadPage, aNote, NOW } from "#test/support/a-lead.ts"
import type { LeadNote, LeadPage } from "../../contract.ts"
import { leadNotes, type NotesState } from "./notes.ts"
import { Notes } from "./notes-section.tsx"

// DN-74: how notes look, and where the focus goes. What each answer does:
// notes.test.ts.
beforeEach(() => screen.viewport(400, 1400))
afterEach(async () => {
  await commands.emulateMedia({ reducedMotion: "no-preference" })
  await inTheme("light")
})

const OLD = aNote({ noteId: "old" as never, createdAt: new Date(NOW - 9e7) })
const FRESH = aNote({ noteId: "fresh" as never, text: "Asks for a price." })

/** The notes of a lead whose server says yes to everything. */
async function notes(
  next: Partial<NotesState> = {},
  {
    all = [FRESH, OLD],
    offline = false,
  }: { all?: LeadNote[]; offline?: boolean } = {}
) {
  let lead: LeadPage = aLeadPage({ notes: all })
  const heard = new Set<() => void>()
  const page = {
    state: () => ({ lead, offline }) as never,
    change: (to: (lead: LeadPage) => LeadPage) => {
      lead = to(lead)
      for (const hear of heard) hear()
    },
    tryAgain: async () => true,
    signedOut: () => undefined,
  }
  const api = async () => ({
    kind: "done" as const,
    value: { version: 2, changed: true, notes: all } as never,
  })
  const real = leadNotes({ page, api })
  // Only until something happens: from then on, what the page itself says.
  const shown = { ...real.state(), ...next }
  const first = real.state()
  const mine = {
    ...real,
    state: () => (real.state() === first ? shown : real.state()),
  }
  const root = createRootRoute()
  const Page = () => {
    const now = useSyncExternalStore(
      (hear) => {
        heard.add(hear)
        return () => heard.delete(hear)
      },
      () => lead
    )
    return (
      <div className="flex max-w-150 flex-col gap-3 p-4">
        <h1>Larkhaven Bakery</h1>
        <Notes
          lead={now}
          notes={mine}
          offline={offline}
          at={NOW}
          isOpenAtFirst
        />
        <Link to="/leads" search={{} as never}>
          Leads
        </Link>
      </div>
    )
  }
  const router = createRouter({
    history: createMemoryHistory({ initialEntries: ["/leads/1"] }),
    routeTree: root.addChildren([
      createRoute({
        getParentRoute: () => root,
        path: "/leads",
        component: () => <h1>All leads</h1>,
      }),
      createRoute({
        getParentRoute: () => root,
        path: "/leads/$leadId",
        component: Page,
      }),
    ]),
  })
  await router.load()
  const el = render(<RouterProvider router={router} />)
    .parentElement as HTMLElement
  await expect.element(screen.getByRole("heading", { level: 1 })).toBeVisible()
  return { el, router }
}

const button = (name: string | RegExp) => screen.getByRole("button", { name })
const field = (name = "Write a note") => screen.getByRole("textbox", { name })
const LONG = "Larkhavenharbourboatbuildersandsailmakers".repeat(3)
const AT = OLD.noteId
const STATES: Record<string, Parameters<typeof notes>> = {
  written: [{ draft: "Call before noon." }],
  "too long": [{ draft: "a".repeat(5001) }],
  failed: [
    {
      draft: LONG,
      failed: { at: "lead-note", words: "That didn’t reach Driftnet." },
    },
  ],
  changed: [{ editing: { note: OLD, text: LONG } }],
  "changed elsewhere": [
    { editing: { note: OLD, text: LONG, clash: aNote({ text: LONG }) } },
  ],
  "removed elsewhere": [
    { editing: { note: OLD, text: "Mine", clash: "removed" } },
  ],
  "removed here": [
    { removed: [OLD], failed: { at: AT, words: "It can’t come back." } },
    { all: [FRESH] },
  ],
  none: [{}, { all: [] }],
}

test.each(Object.entries(STATES))(
  "%s: axe and contrast in both themes; at 320px it fits, with 44px to tap",
  async (name, state) => {
    await screen.viewport(320, 2600)
    await commands.emulateMedia({ reducedMotion: "reduce" })
    const { el } = await notes(...state)
    expect(document.documentElement.scrollWidth).toBe(320)
    const small = [...el.querySelectorAll("button, textarea")]
      .filter((one) => {
        const { width, height } = one.getBoundingClientRect()
        return width > 0 && (height < 43.5 || width < 43.5)
      })
      .map((one) => one.textContent || one.ariaLabel)
    expect(small).toEqual([])
    expect(await axeBoth(el)).toEqual({ light: [], dark: [] })
    // What is off is paler, and may be.
    if (name === "too long") return
    await wallpaperReady()
    for (const theme of ["light", "dark"] as const) {
      await inTheme(theme)
      await screen.screenshot({
        path: `../../../../../.vitest/notes-${name.replaceAll(" ", "-")}-${theme}.png`,
      })
      expect(await worstContrast(el)).toBeGreaterThanOrEqual(4.5)
    }
  }
)

test("written with the keyboard alone, and the next one can follow", async () => {
  await notes()
  await userEvent.click(field())
  await userEvent.keyboard("First line{Enter}second line")
  await userEvent.keyboard("{Tab}{Enter}")
  await expect.element(screen.getByText("First line second line")).toBeVisible()
  await expect.element(field()).toHaveValue("")
  await expect.element(field()).toHaveFocus()
})

test("the field grows with what is written, up to a point", async () => {
  await notes()
  const height = () => field().element().getBoundingClientRect().height
  const empty = height()
  await userEvent.fill(field(), "line\n".repeat(5))
  expect(height()).toBeGreaterThan(empty + 60)
  await userEvent.fill(field(), "line\n".repeat(60))
  expect(height()).toBeLessThanOrEqual(256)
})

test("Edit: the cursor stands behind the last word; Save, and back to Edit", async () => {
  await notes()
  const edit = button(/^Edit the note of 3 h ago/)
  await userEvent.click(edit)
  await expect.element(field("Edit the note")).toHaveFocus()
  await userEvent.keyboard(" Soon.")
  await userEvent.click(button("Save"))
  await expect
    .element(screen.getByText("Asks for a price. Soon."))
    .toBeVisible()
  await expect.element(edit).toHaveFocus()
})

test("Escape asks before words are lost, and Keep writing goes on", async () => {
  await notes()
  await userEvent.click(button(/^Edit the note of 3 h ago/))
  await userEvent.keyboard(" Soon.{Escape}")
  await expect.element(button("Keep writing")).toHaveFocus()
  await userEvent.keyboard("{Enter}")
  await expect.element(field("Edit the note")).toHaveFocus()
  await userEvent.keyboard("{Escape}")
  await userEvent.click(button("Discard"))
  await expect.element(button(/^Edit the note of 3 h ago/)).toHaveFocus()
  await expect.element(screen.getByText("Asks for a price.")).toBeVisible()
})

test("Remove: Undo has the focus in its place, and brings it back", async () => {
  await notes()
  await userEvent.click(button(/^Remove the note of 3 h ago/))
  await expect.element(button("Undo")).toHaveFocus()
  await userEvent.keyboard("{Enter}")
  await expect.element(button(/^Edit the note of 3 h ago/)).toHaveFocus()
})

test("leaving the page asks when something is written", async () => {
  const { router } = await notes()
  const path = () => router.history.location.pathname
  await userEvent.fill(field(), "Not yet saved")
  await userEvent.click(screen.getByRole("link", { name: "Leads" }))
  await userEvent.click(button("Keep writing"))
  expect(path()).toBe("/leads/1")
  await expect.element(field()).toHaveValue("Not yet saved")
  await userEvent.click(screen.getByRole("link", { name: "Leads" }))
  await userEvent.click(button("Discard"))
  await expect.poll(path).toBe("/leads")
})
