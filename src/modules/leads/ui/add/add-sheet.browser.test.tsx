import { afterEach, beforeEach, expect, test } from "vite-plus/test"
import { commands, page as screen, userEvent } from "vite-plus/test/browser"
import {
  axeBoth,
  finished,
  inTheme,
  render,
  wallpaperReady,
  worstContrast,
} from "#test/browser/harness.ts"
import type { callApi } from "../list/state.ts"
import { addLead } from "./add-lead.ts"
import { AddRound, AddSheet } from "./add-sheet.tsx"

// DN-71: how the sheet looks, where the focus goes, and what closes it. What
// each answer does: add-lead.test.ts.
afterEach(async () => {
  await commands.emulateMedia({ reducedMotion: "no-preference" })
  await inTheme("light")
})
beforeEach(() => screen.viewport(400, 900))

type Answer = Awaited<ReturnType<typeof callApi>>

/** What our server says to each call. */
let answers: () => Answer | Promise<Answer>

async function open(answer: Answer | "never" = { kind: "failed" }) {
  answers = () => (answer === "never" ? new Promise(() => {}) : answer)
  const sheet = addLead({
    api: (async () => answers()) as typeof callApi,
    say: { tell: () => {} },
    again: () => {},
    find: () => {},
  })
  render(
    <div>
      <AddRound sheet={sheet} offline={false} />
      <AddSheet sheet={sheet} />
    </div>
  )
  await button("Add a lead").click()
  await expect.element(dialog()).toBeVisible()
  await finished(dialog().element())
  return sheet
}

const button = (name: string) =>
  screen.getByRole("button", { name, exact: true })
const dialog = () => screen.getByRole("dialog", { name: "Add a lead" })
const question = () => screen.getByRole("alertdialog")
const what = () => screen.getByRole("textbox", { name: "Website or name" })
const note = () => screen.getByRole("textbox", { name: "Note if you like" })

/** axe, and contrast on the drawn pixels, by day and by night. */
async function isReadable(...parts: (HTMLElement | SVGElement)[]) {
  await commands.emulateMedia({ reducedMotion: "reduce" })
  const popup = dialog().element() as HTMLElement
  expect(await axeBoth(popup)).toEqual({ light: [], dark: [] })
  await wallpaperReady()
  for (const theme of ["light", "dark"] as const) {
    await inTheme(theme)
    const drawn: number[] = []
    for (const part of parts)
      drawn.push(await worstContrast(part as HTMLElement))
    expect({
      theme,
      faint: drawn.filter((contrast) => contrast < 4.5),
    }).toEqual({ theme, faint: [] })
  }
}

test("empty, it can be read, and has room for a finger", async () => {
  await open()
  await isReadable(screen.getByText("One of the two is enough.").element())
  for (const one of [what(), note(), button("Cancel"), button("Add")])
    expect(one.element().getBoundingClientRect().height).toBeGreaterThanOrEqual(
      44
    )
})

test("problems stand at their fields, and the first has the focus", async () => {
  await open()
  await note().fill("a".repeat(5001))
  await button("Add").click()
  await expect.element(what()).toHaveFocus()
  await expect
    .element(what())
    .toHaveAccessibleDescription("Enter a website or a name.")
  await expect
    .element(note())
    .toHaveAccessibleDescription("That’s 1 character too long.")
  await isReadable(
    screen.getByText("Enter a website or a name.").element(),
    screen.getByText("That’s 1 character too long.").element()
  )
})

test("no answer: it says so, and Enter in the field tries again", async () => {
  await open()
  await what().fill("larkhaven.example")
  await userEvent.keyboard("{Enter}")
  const alert = screen.getByRole("alert")
  await expect.element(alert.getByText("No answer from Driftnet")).toBeVisible()
  await expect.element(what()).toHaveValue("larkhaven.example")
  await expect.element(button("Try again")).toBeVisible()
  await isReadable(alert.element())
  // What becomes of it if it is thrown away isn't sure either.
  await userEvent.keyboard("{Escape}")
  await expect
    .element(question())
    .toHaveAccessibleDescription(/it may be in your leads already/)
  // Escape is for the question, not for what is under it.
  await userEvent.keyboard("{Escape}")
  await expect.element(question()).not.toBeInTheDocument()
  await expect.element(what()).toHaveValue("larkhaven.example")
})

test("on its way, Escape doesn’t close it", async () => {
  await open("never")
  await what().fill("Lark")
  await userEvent.keyboard("{Enter}")
  await expect.element(button("Adding…")).toBeVisible()
  await userEvent.keyboard("{Escape}")
  await expect.element(dialog()).toBeVisible()
  await expect.element(question()).not.toBeInTheDocument()
})

test("empty, Escape closes it, and the focus is where it was", async () => {
  await open()
  await userEvent.keyboard("{Escape}")
  await expect.element(dialog()).not.toBeInTheDocument()
  await expect.element(button("Add a lead")).toHaveFocus()
})

test("with words in it, it asks: Enter keeps them, Discard doesn’t", async () => {
  await open()
  await what().fill("Lark")
  await userEvent.keyboard("{Escape}")
  await expect.element(button("Keep writing")).toHaveFocus()
  await userEvent.keyboard("{Enter}")
  await expect.element(question()).not.toBeInTheDocument()
  await expect.element(what()).toHaveValue("Lark")
  await button("Cancel").click()
  await expect.element(question()).toBeVisible()
  await finished(question().element())
  expect(await axeBoth(question().element() as HTMLElement)).toEqual({
    light: [],
    dark: [],
  })
  await button("Discard").click()
  await expect.element(dialog()).not.toBeInTheDocument()
  await expect.element(button("Add a lead")).toHaveFocus()
  await button("Add a lead").click()
  await expect.element(what()).toHaveValue("")
})

test("Tab goes through it in the order you see, and stays in it", async () => {
  await open()
  await expect.element(what()).toHaveFocus()
  for (const next of [note(), button("Cancel"), button("Add")]) {
    await userEvent.keyboard("{Tab}")
    await expect.element(next).toHaveFocus()
    // Where you are can be seen.
    const { outlineStyle, boxShadow } = getComputedStyle(next.element())
    expect(`${outlineStyle} ${boxShadow}`).not.toBe("none none")
  }
  await userEvent.keyboard("{Tab}{Tab}{Tab}")
  expect(dialog().element().contains(document.activeElement)).toBe(true)
})

test("a try before came through: both ways on have room, and the focus stays", async () => {
  await open()
  await what().fill("Lark")
  await userEvent.keyboard("{Enter}")
  await expect.element(button("Try again")).toBeVisible()
  await what().fill("Larkhaven")
  // The first try is there: the one typed now has other words.
  let calls = 0
  const added = { result: "added", leadId: "made up" }
  answers = () =>
    (calls += 1) === 1
      ? { kind: "used-key" }
      : { kind: "done", value: added as never }
  await userEvent.keyboard("{Enter}")
  const alert = screen.getByRole("alert")
  await expect.element(alert.getByText(/may be in your leads/)).toBeVisible()
  await isReadable(alert.element())
  for (const one of [button("Look"), button("Add it as a new one")])
    expect(one.element().getBoundingClientRect().height).toBeGreaterThanOrEqual(
      24
    )
  answers = () => ({ kind: "failed" })
  await button("Add it as a new one").click()
  await expect.element(button("Try again")).toBeVisible()
  expect(dialog().element().contains(document.activeElement)).toBe(true)
})

test("at 200 % on a small phone nothing is cut off, and all can be reached", async () => {
  // 320 wide is 640 at 200 %; the keyboard takes half of the height.
  await screen.viewport(320, 360)
  const sheet = await open()
  await what().fill("a".repeat(120))
  await userEvent.keyboard("{Enter}")
  await expect.element(button("Try again")).toBeVisible()
  sheet.type("note", "a line\n".repeat(40))
  const popup = dialog().element()
  expect(popup.getBoundingClientRect().top).toBeGreaterThanOrEqual(0)
  const cutOff = [...popup.querySelectorAll("*")].filter(
    (part) =>
      !part.classList.contains("sr-only") &&
      part.scrollWidth > part.clientWidth + 1 &&
      getComputedStyle(part).overflowX === "hidden"
  )
  expect(cutOff).toEqual([])
  // Typed again, it is "Add" again.
  await expect.element(button("Add")).toBeVisible()
  button("Add").element().scrollIntoView()
  await expect.element(button("Add")).toBeInViewport({ ratio: 1 })
})
