import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router"
import { renderToString } from "react-dom/server"
import { expect, test, vi } from "vite-plus/test"
import { aLeadPage, aNote } from "#test/support/a-lead.ts"
import type { LeadPage } from "./lead-page.ts"
import { Leftover, wordsOf } from "./leftover.tsx"
import { notesOf } from "./notes.ts"

// DN-74: what is left when the lead goes. Copy, in a browser:
// notes-on-the-page.browser.test.tsx.
const NOTE = aNote({ text: "Call before noon." })
const page = {
  state: () => ({ lead: aLeadPage({ notes: [NOTE] }), offline: false }),
} as unknown as LeadPage

async function draw() {
  const router = createRouter({
    history: createMemoryHistory(),
    routeTree: createRootRoute({ component: () => <Leftover page={page} /> }),
  })
  await router.load()
  return renderToString(<RouterProvider router={router} />)
}

test("nothing, when all was saved; else each of your words", async () => {
  expect(await draw()).not.toContain("What you wrote")
  const notes = notesOf(page)
  notes.write("Half a thought")
  notes.edit(NOTE.noteId)
  notes.rewrite("Call after noon.")
  const html = await draw()
  expect(html).toContain("What you wrote isn’t saved")
  expect(html).toContain("Half a thought")
  expect(html).toContain("Call after noon.")
  expect(html.match(/>Copy</g)).toHaveLength(2)
})

test("it asks before you leave until each text was copied", async () => {
  const writeText = vi.fn<(text: string) => Promise<void>>()
  vi.stubGlobal("navigator", { clipboard: { writeText } })
  const { words, copy, isUnsaved } = wordsOf(page)
  const [first = "", second = ""] = words
  writeText.mockRejectedValueOnce(new Error("not here"))
  expect(await copy(first)).toBe("failed")
  writeText.mockResolvedValue()
  expect(await copy(first)).toBe("done")
  expect(isUnsaved()).toBe(true)
  expect(await copy(second)).toBe("done")
  expect(isUnsaved()).toBe(false)
  vi.unstubAllGlobals()
})
