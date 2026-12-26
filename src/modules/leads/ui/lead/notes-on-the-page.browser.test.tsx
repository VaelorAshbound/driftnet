import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Link,
  RouterProvider,
} from "@tanstack/react-router"
import { beforeEach, describe, expect, test, vi } from "vite-plus/test"
import { page as screen, userEvent } from "vite-plus/test/browser"
import { leaveSignedOut } from "#/modules/foundation/client"
import { render } from "#test/browser/harness.ts"
import { aLeadPage, aNote, anEvent, NOW } from "#test/support/a-lead.ts"
import type { LeadNote } from "../../contract.ts"
import { leadPage } from "./lead-page.ts"
import { LeadScreen } from "./lead-screen.tsx"

// DN-74: the notes in the whole page, where they fold, move and go. The
// notes alone: notes-section.browser.test.tsx.
beforeEach(() => screen.viewport(400, 1400))

const DAY = 24 * 60 * 60_000
const OLD = aNote({
  noteId: "old" as never,
  text: "Old words",
  createdAt: new Date(NOW - 2 * DAY),
  updatedAt: new Date(NOW - 2 * DAY),
})
const FRESH = aNote({ noteId: "fresh" as never, text: "Fresh words" })
const WIDE = [1280, 1400] as const
const NARROW = [800, 1400] as const

type Answer = object | Promise<object>

/** The whole page of a lead, and a server that says yes to everything. */
async function open(all: LeadNote[]) {
  const server = {
    notes: all,
    isGone: false,
    save: (): Answer => ({ kind: "done", value: { version: 2 } }),
  }
  const ours = {
    lead: {
      get: async () =>
        server.isGone
          ? { kind: "missing" }
          : { kind: "done", value: aLeadPage({ notes: server.notes }) },
      timeline: async () => ({
        kind: "done",
        value: {
          items: [anEvent(), anEvent({ eventId: "e2" as never })],
          nextCursor: null,
        },
      }),
    },
    note: {
      save: async () => server.save(),
      remove: async () => ({ kind: "done", value: { changed: true } }),
    },
  }
  const api = (async (ask: (from: typeof ours) => unknown) =>
    ask(ours)) as never
  const page = leadPage({ leadId: "1", api, report: async () => undefined })
  const root = createRootRoute()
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
        component: () => (
          <>
            <LeadScreen leadId="1" page={page} />
            <Link to="/leads" search={{} as never}>
              Away
            </Link>
          </>
        ),
      }),
    ]),
  })
  await router.load()
  render(<RouterProvider router={router} />)
  await expect.element(heading("Notes")).toBeVisible()
  const comeBack = () => document.dispatchEvent(new Event("visibilitychange"))
  return { server, page, comeBack }
}

const heading = (name: string) =>
  screen.getByRole("heading", { name: new RegExp(`^${name}`) })
const button = (name: string | RegExp) => screen.getByRole("button", { name })
const field = (name = "Write a note") => screen.getByRole("textbox", { name })
const EDIT = "Edit the note"
const CONFLICT = () => ({ kind: "conflict" })

describe("the one you change stays in sight, with the cursor in it", () => {
  test("when a new one is saved over it", async () => {
    await open([FRESH])
    await userEvent.click(button(/^Edit the note/))
    await userEvent.keyboard(", and more")
    await userEvent.fill(field(), "Another")
    await userEvent.click(button("Save note"))
    await expect.element(screen.getByText("Another")).toBeVisible()
    // What is folded is `inert`: no role finds it.
    await expect.element(field(EDIT)).toHaveValue("Fresh words, and more")
  })

  test("when a newer one comes from another device", async () => {
    const { server, comeBack } = await open([FRESH])
    await userEvent.click(button(/^Edit the note/))
    await userEvent.keyboard(", and more")
    const newer = aNote({
      noteId: "newer" as never,
      text: "From the laptop",
      createdAt: new Date(NOW - 1000),
    })
    server.notes = [newer, FRESH]
    comeBack()
    await expect.element(screen.getByText("From the laptop")).toBeVisible()
    await expect.element(field(EDIT)).toHaveFocus()
    await userEvent.keyboard(".")
    await expect.element(field(EDIT)).toHaveValue("Fresh words, and more.")
  })

  test("when you turn the tablet", async () => {
    await screen.viewport(...WIDE)
    await open([FRESH, OLD])
    await userEvent.click(button(/^Edit the note.*Old words$/))
    await userEvent.keyboard(", and more{ArrowLeft}{ArrowLeft}")
    await screen.viewport(...NARROW)
    await expect.element(field(EDIT)).toHaveFocus()
    await userEvent.keyboard("!")
    await expect.element(field(EDIT)).toHaveValue("Old words, and mo!re")
  })
})

describe("a turned tablet", () => {
  test("half a new note: the words and the cursor stay", async () => {
    await screen.viewport(...WIDE)
    await open([FRESH, OLD])
    await userEvent.click(field())
    await userEvent.keyboard("Half a thou")
    await screen.viewport(...NARROW)
    await expect.element(field()).toHaveValue("Half a thou")
    await expect.element(field()).toHaveFocus()
  })

  test("where you went after a note keeps the focus", async () => {
    await screen.viewport(...WIDE)
    await open([FRESH, OLD])
    await userEvent.click(button(/^Edit the note.*Fresh words$/))
    await userEvent.click(button("Cancel"))
    const history = button(/^History/).element() as HTMLElement
    history.focus()
    await screen.viewport(...NARROW)
    await expect.poll(() => history.isConnected).toBe(true)
    await new Promise((done) => setTimeout(done, 100))
    expect(document.activeElement).toBe(history)
  })
})

describe("the focus has a place", () => {
  test("after the 100th note, whose field is gone", async () => {
    const all = Array.from({ length: 99 }, (_, nth) =>
      aNote({ noteId: `n${nth}` as never })
    )
    await open(all)
    await userEvent.click(field())
    await userEvent.keyboard("The last one{Tab}{Enter}")
    await expect
      .element(screen.getByText("100 notes is the most.", { exact: false }))
      .toBeVisible()
    await expect.element(heading("Notes")).toHaveFocus()
  })

  test("after yours is discarded, of one that was removed elsewhere", async () => {
    const { server } = await open([FRESH])
    await userEvent.click(button(/^Edit the note/))
    await userEvent.keyboard(", and more")
    Object.assign(server, { save: CONFLICT, notes: [] })
    await userEvent.click(button("Save"))
    await userEvent.click(button("Discard yours"))
    await expect.element(heading("Notes")).toHaveFocus()
  })

  test("after Cancel, of one that was removed elsewhere", async () => {
    const { server, page, comeBack } = await open([FRESH])
    await userEvent.click(button(/^Edit the note/))
    server.notes = []
    comeBack()
    await expect.poll(() => page.state().lead?.notes).toEqual([])
    await userEvent.click(button("Cancel"))
    await expect.element(heading("Notes")).toHaveFocus()
  })

  test("after Undo, of one that comes back among the older ones", async () => {
    const { server } = await open([FRESH])
    await userEvent.click(button(/^Remove the note/))
    await expect.element(button("Undo")).toHaveFocus()
    const newer = aNote({
      noteId: "newer" as never,
      text: "From the laptop",
      createdAt: new Date(NOW - 1000),
    })
    server.notes = [newer, FRESH]
    await userEvent.keyboard("{Enter}")
    await expect.element(screen.getByText("From the laptop")).toBeVisible()
    await expect.element(heading("Notes")).toHaveFocus()
  })

  test("after Keep mine, and it failed", async () => {
    const { server } = await open([FRESH])
    await userEvent.click(button(/^Edit the note/))
    await userEvent.keyboard(", and more")
    server.save = CONFLICT
    server.notes = [{ ...FRESH, text: "Theirs", version: 2 }]
    await userEvent.click(button("Save"))
    await expect.element(screen.getByText("Theirs")).toBeVisible()
    server.save = () => ({ kind: "failed" })
    await userEvent.click(button("Keep mine"))
    await expect.element(button("Try again")).toBeVisible()
    await expect.element(field(EDIT)).toHaveFocus()
  })
})

test("theirs, by its button; not while another one is on its way", async () => {
  const { server } = await open([FRESH])
  await userEvent.click(button(/^Edit the note/))
  await userEvent.keyboard(", and more")
  server.save = CONFLICT
  server.notes = [{ ...FRESH, text: "Theirs", version: 2 }]
  await userEvent.click(button("Save"))
  await expect.element(button("Use theirs")).toBeEnabled()
  let done: (answer: object) => void = () => {}
  server.save = () => new Promise((answer) => (done = answer))
  await userEvent.fill(field(), "Another")
  await userEvent.click(button("Save note"))
  await expect.element(button("Use theirs")).toBeDisabled()
  await expect.element(button("Keep mine")).toBeDisabled()
  done({ kind: "done", value: { version: 1 } })
  await userEvent.click(button("Use theirs"))
  await expect.element(button("Use theirs")).not.toBeInTheDocument()
  await expect.element(screen.getByText("Theirs")).toBeInTheDocument()
})

// That closing the page asks too: e2e/lead.spec.ts.
test("signed out, with words that aren't saved: the page stays", async () => {
  await open([FRESH])
  const replace = vi.fn<(to: string) => void>()
  const on = {
    location: { pathname: "/leads/1", search: "", replace },
  } as never
  await userEvent.fill(field(), "Not yet saved")
  expect(leaveSignedOut(on)).toBe(false)
  expect(replace).not.toHaveBeenCalled()
  await userEvent.fill(field(), "")
  expect(leaveSignedOut(on)).toBe(true)
  expect(replace).toHaveBeenCalledOnce()
})

describe("the lead goes while you write", () => {
  const goes = async () => {
    const { server, comeBack } = await open([FRESH])
    await userEvent.fill(field(), "Long and careful words")
    server.isGone = true
    comeBack()
    await expect.element(screen.getByText("This lead is gone")).toBeVisible()
    await expect
      .element(screen.getByText("Long and careful words"))
      .toBeVisible()
  }
  const away = () =>
    userEvent.click(screen.getByRole("link", { name: "Back to the leads" }))
  const list = screen.getByRole("heading", { name: "All leads" })

  test("your words are there to copy; then you can go", async () => {
    const write = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue()
    await goes()
    await userEvent.click(button("Copy"))
    expect(write).toHaveBeenCalledWith("Long and careful words")
    await expect.element(button("Copied")).toHaveFocus()
    await away()
    await expect.element(list).toBeVisible()
  })

  test("leaving without a copy asks first", async () => {
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error())
    await goes()
    await userEvent.click(button("Copy"))
    await expect
      .element(screen.getByText(/^That didn’t work here/))
      .toBeVisible()
    await away()
    await userEvent.click(button("Stay"))
    await expect
      .element(screen.getByText("Long and careful words"))
      .toBeVisible()
    await away()
    await userEvent.click(button("Discard"))
    await expect.element(list).toBeVisible()
  })
})
