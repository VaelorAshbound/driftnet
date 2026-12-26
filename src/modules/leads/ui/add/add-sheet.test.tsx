import { renderToString } from "react-dom/server"
import { describe, expect, test, vi } from "vite-plus/test"
import { type AddState, addLead, NOTE, WHAT } from "./add-lead.ts"
import {
  AddButton,
  AddForm,
  AddRound,
  AddSheet,
  focusOn,
  startOn,
  whatIsLost,
} from "./add-sheet.tsx"

// DN-71: what each state of the sheet draws, without a browser. How it looks
// and where the focus goes: add-sheet.browser.test.tsx.
const sheet = addLead({ again: () => {}, find: () => {} })
const form = (next: Partial<AddState> = {}) =>
  renderToString(
    <AddForm sheet={sheet} state={{ ...sheet.state(), ...next }} />
  ).replaceAll("<!-- -->", "")

describe("the form", () => {
  test("empty: one of the two is enough", () => {
    const html = form()
    expect(html).toContain("One of the two is enough.")
    expect(html).not.toMatch(/\sstyle=/)
  })

  test.each([
    ["www.larkhaven.example/", "A website: larkhaven.example<"],
    ["Larkhaven Bakery", "A name. A website finds more."],
  ])("says back what it took “%s” for", (what, words) => {
    expect(form({ what })).toContain(words)
  })

  test("a problem stands at its field, which names it", () => {
    const html = form({ problem: { what: "Not this.", note: "Too long." } })
    expect(html).toContain(`aria-describedby="${WHAT}-error"`)
    expect(html).toContain(`aria-describedby="${NOTE}-error"`)
    expect(html).toContain("Not this.")
    expect(html).toContain("Too long.")
    expect(html).not.toContain("One of the two")
  })

  test("while it is sent nothing can change", () => {
    const html = form({ isSending: true, what: "Lark" })
    expect(html).toContain("Adding…")
    expect(html.match(/readonly=""/gi)).toHaveLength(2)
    expect(html.match(/aria-disabled="true"/g)).toHaveLength(2)
  })

  test("without a connection: why it can’t go, and that it stays", () => {
    const html = form({ offline: true, what: "Lark" })
    expect(html).toContain("What you typed stays here until you’re back.")
    expect(html).toContain('role="status"')
  })

  test.each([
    [{ kind: "failed" }, "Trying again won’t add it twice.", "Try again"],
    [{ kind: "blocked" }, "They asked to be deleted", "Add"],
    [{ kind: "full" }, "It has 100 notes", "Add"],
    [
      { kind: "unsure", words: "Lark" },
      "This may be in your leads already",
      "Look",
    ],
    [{ kind: "limited", words: "In 2 minutes." }, "In 2 minutes.", "Add"],
  ] as const)("the answer %o", (said, words, action) => {
    const html = form({ said })
    expect(html).toContain('role="alert"')
    expect(html).toContain(words)
    expect(html).toContain(`${action}</button>`)
  })
})

test("without a connection there is nothing to look at, or to add", () => {
  const said = { kind: "unsure", words: "Lark" } as const
  // Look, as a new one, and Add.
  const off = form({ said, offline: true }).match(/aria-disabled="true"/g)
  expect(off).toHaveLength(3)
})

test("the ways in are off without a connection, and say why", () => {
  for (const Way of [AddRound, AddButton]) {
    const off = renderToString(<Way sheet={sheet} offline />)
    expect(off).toContain('aria-disabled="true"')
    expect(off).toContain('aria-describedby="offline-why"')
    const on = renderToString(<Way sheet={sheet} offline={false} />)
    expect(on).not.toContain('aria-disabled="true"')
    expect(on).not.toContain("aria-describedby")
  }
})

test("closed, it draws nothing", () => {
  expect(renderToString(<AddSheet sheet={sheet} />)).not.toContain("Website")
})

test("the focus goes to the field, and selects nothing in it", () => {
  const field = { focus: vi.fn<() => void>(), select: vi.fn<() => void>() }
  const getElementById = vi.fn<(id: string) => HTMLElement | null>((id) =>
    id === NOTE ? (field as unknown as HTMLElement) : null
  )
  focusOn(null, { getElementById })
  expect(field.focus).not.toHaveBeenCalled()
  focusOn({ field: NOTE }, { getElementById })
  expect(field.focus).toHaveBeenCalledOnce()
  expect(field.select).not.toHaveBeenCalled()
})

test("the focus starts in the field, and on a phone on the sheet itself", () => {
  const popup = {} as HTMLElement
  const field = { closest: () => popup } as unknown as HTMLElement
  const on = (isFinger: boolean) => ({
    document: { getElementById: () => field },
    matchMedia: () => ({ matches: isFinger }),
  })
  expect(startOn(on(false))).toBe(field)
  expect(startOn(on(true))).toBe(popup)
})

describe("“Discard this lead?” says what would be lost", () => {
  const tries = [{ entry: { name: "Lark" }, words: "Lark" }]
  test.each([
    ["never sent", { what: "Lark", tries: [] }, "What you typed isn’t saved."],
    [
      "sent as it is, without an answer",
      { what: " Lark ", tries },
      "There was no answer, so it may be in your leads already.",
    ],
    [
      "changed since",
      { what: "Lark", note: "Call first", tries },
      "A try before this may be in your leads. What you changed since isn’t saved.",
    ],
  ])("%s", (_, state, words) => {
    expect(whatIsLost({ ...sheet.state(), ...state })).toBe(words)
  })
})
