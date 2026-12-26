import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router"
import { renderToString } from "react-dom/server"
import { expect, test, vi } from "vite-plus/test"
import { aNote, NOW } from "#test/support/a-lead.ts"
import type { LeadNote } from "../../contract.ts"
import { leadNotes, NEW_NOTE, NOTES, type NotesState } from "./notes.ts"
import { focusOn, Notes, onlyEscape, submits } from "./notes-section.tsx"

// DN-74: what each state of the notes draws, without a browser. What each
// answer does: notes.test.ts.
const NOTE = aNote({ text: "Call before noon." })

/** Without React's marks between two pieces of text. */
async function draw(
  next: Partial<NotesState> = {},
  {
    all = [NOTE],
    offline = false,
  }: { all?: LeadNote[]; offline?: boolean } = {}
) {
  const notes = leadNotes({ page: {} as never })
  const state = { ...notes.state(), ...next }
  const router = createRouter({
    history: createMemoryHistory(),
    routeTree: createRootRoute({
      component: () => (
        <Notes
          lead={{ notes: all }}
          notes={{ ...notes, state: () => state }}
          offline={offline}
          at={NOW}
          isOpenAtFirst
        />
      ),
    }),
  })
  await router.load()
  const html = renderToString(<RouterProvider router={router} />)
  return html.replaceAll("<!-- -->", "")
}

test("none: a field, and who sees them", async () => {
  const html = await draw({}, { all: [] })
  expect(html).toContain('aria-label="Write a note"')
  expect(html).toContain("Only you see these.")
  expect(html).not.toContain("Save note")
})

test("one: its words, its day, and when it was changed", async () => {
  const changed = aNote({ updatedAt: new Date(NOW - 60 * 60_000) })
  expect(await draw()).toContain("Call before noon.")
  expect(await draw()).not.toContain("changed")
  expect(await draw({}, { all: [changed] })).toContain(
    "3 h ago, changed 1 h ago"
  )
})

test("something is written: it can be saved", async () => {
  expect(await draw({ draft: "Now" })).toContain("Save note")
  const saving = await draw({ draft: "Now", busy: NEW_NOTE })
  expect(saving).toContain("Saving…")
  expect(saving).toMatch(/readonly=""/i)
})

test("too long: by how many, and the field says it is wrong", async () => {
  const html = await draw({ draft: "a".repeat(5001) })
  expect(html).toContain("That’s 1 character too long.")
  expect(html).toContain('aria-describedby="lead-note-error"')
  expect(await draw({ draft: "a".repeat(6500) })).toContain(
    "That’s 1,500 characters too long."
  )
})

test("100 of them: no field, but for what is written in it already", async () => {
  const all = Array.from({ length: 100 }, (_, nth) =>
    aNote({ noteId: `n${nth}` as never })
  )
  const html = await draw({}, { all })
  expect(html).toContain("100 notes is the most. Remove one to write another.")
  expect(html).not.toContain("<textarea")
  const written = await draw({ draft: "Mine" }, { all })
  expect(written).toContain("<textarea")
  expect(written).toContain("100 notes is the most. Remove one to save this.")
})

test("it failed: at the note it happened to, and again", async () => {
  const failed = { at: NEW_NOTE, words: "That didn’t reach Driftnet." } as const
  const fresh = await draw({ draft: "Now", failed })
  expect(fresh).toContain("That didn’t reach Driftnet.")
  expect(fresh).toContain("Try again")
  const at = NOTE.noteId
  const removing = await draw({ failed: { at, words: "Still there." } })
  expect(removing).toContain("Still there.")
  const editing = { note: NOTE, text: "New" }
  const saving = await draw({ editing, failed: { at, words: "Not yet." } })
  expect(saving).toContain("Not yet.")
  expect(saving).toContain("Try again")
})

test("changed on another device: theirs beside yours", async () => {
  const clash = aNote({ text: "Closed on Mondays." })
  const html = await draw({ editing: { note: NOTE, text: "Mine", clash } })
  expect(html).toContain("This note changed on another device")
  expect(html).toContain("Closed on Mondays.")
  expect(html).toContain("Use theirs")
  expect(html).toContain("Keep mine")
})

test("removed on another device: yours can be a new one", async () => {
  const editing = { note: NOTE, text: "Mine", clash: "removed" } as const
  const html = await draw({ editing }, { all: [] })
  expect(html).toContain("Removed on another device")
  expect(html).toContain("Save as a new note")
  expect(html).toContain("Discard yours")
})

test("removed here: Undo in its place, also when that failed", async () => {
  const failed = { at: NOTE.noteId, words: "Too late." }
  const html = await draw({ removed: [NOTE], failed }, { all: [] })
  expect(html).toContain("Note removed")
  expect(html).toContain("Undo")
  expect(html).toContain("Too late.")
  expect(html).not.toContain("Call before noon.")
})

test("removed here, and there again by now: it is a note like any other", async () => {
  const html = await draw({ removed: [NOTE] })
  expect(html).toContain("Call before noon.")
  expect(html).not.toContain("Note removed")
})

test("without a connection: off, and why", async () => {
  const html = await draw({ draft: "Now" }, { offline: true })
  // Save, Edit and Remove.
  expect(html.match(/aria-disabled="true"/g)).toHaveLength(3)
  expect(html.match(/aria-describedby="offline-why"/g)).toHaveLength(3)
})

const IF_LOST = { isIfLost: true }
test.each([
  ["you asked for it", {}, "history", "undo-1"],
  ["an answer came, and its button is gone", IF_LOST, "body", "undo-1"],
  ["an answer came, and you went on", IF_LOST, "history", "history"],
  ["it is folded away, and can't have it", {}, "history", NOTES],
])("the focus: %s", (_, how, has, gets) => {
  vi.stubGlobal("HTMLTextAreaElement", class {})
  const body = { id: "body" }
  const page = {
    body,
    activeElement: has === "body" ? body : { id: has },
    getElementById: (id: string) => ({
      focus: () => {
        if (id === gets) page.activeElement = { id }
      },
    }),
  }
  focusOn(null, page as never)
  expect(page.activeElement.id).toBe(has)
  focusOn({ field: "undo-1", ...how }, page as never)
  expect(page.activeElement.id).toBe(gets)
  vi.unstubAllGlobals()
})

test("the form saves here, and only Escape leaves the field", () => {
  const save = vi.fn<() => Promise<void>>(async () => {})
  const preventDefault = vi.fn<() => void>()
  submits(save)({ preventDefault })
  expect([save, preventDefault].map((one) => one.mock.calls.length)).toEqual([
    1, 1,
  ])
  const leave = vi.fn<() => void>()
  const stopPropagation = vi.fn<() => void>()
  onlyEscape(leave)({ key: "a", stopPropagation })
  expect(leave).not.toHaveBeenCalled()
  expect(stopPropagation).not.toHaveBeenCalled()
  onlyEscape(leave)({ key: "Escape", stopPropagation })
  expect(leave).toHaveBeenCalledOnce()
  expect(stopPropagation).toHaveBeenCalledOnce()
})

test("in a field the cursor stands behind what is there", () => {
  const setSelectionRange = vi.fn<() => void>()
  class Field {
    value = "Half a thought"
    setSelectionRange = setSelectionRange
    focus = () => {}
  }
  vi.stubGlobal("HTMLTextAreaElement", Field)
  const field = new Field()
  const page = { activeElement: field, getElementById: () => field }
  focusOn({ field: "note" }, page as never)
  expect(setSelectionRange).toHaveBeenCalledWith(14, 14)
  vi.unstubAllGlobals()
})
