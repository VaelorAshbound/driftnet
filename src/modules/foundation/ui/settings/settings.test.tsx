import { RouterContextProvider } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { renderToString } from "react-dom/server"
import { describe, expect, test } from "vite-plus/test"
import { anyRouter } from "#test/support/any-router.ts"
import type { Settings } from "../../contract.ts"
import { draftOf, newOffer } from "./draft.ts"
import SectionForm from "./section-form.tsx"
import { sectionPage, type SectionState } from "./section-page.ts"
import { isSection, type SectionId, TITLES } from "./section-titles.ts"
import { SECTIONS } from "./sections.ts"
import SettingsSections from "./settings-list.tsx"
import { type ListState, settingsListPage } from "./settings-list-page.ts"

// DN-22: what each state of the Settings pages draws, without a browser. How
// it looks and where the focus goes: settings.browser.test.tsx.
const none = { value: null, version: 0 }
const NOTHING: Settings = {
  identity: none,
  company: none,
  offers: none,
  goals: none,
  schedule: none,
  isLegalNameSet: false,
}
const GOALS = { value: { monthlyTargetsCents: [100] }, version: 1 }

const draw = (page: ReactNode) =>
  renderToString(
    <RouterContextProvider router={anyRouter()}>{page}</RouterContextProvider>
  ).replaceAll("<!-- -->", "")

function list(next: Partial<ListState>) {
  const page = settingsListPage()
  const state = { ...page.state(), ...next }
  return draw(<SettingsSections page={{ ...page, state: () => state }} />)
}

function section(
  id: SectionId,
  next: Partial<SectionState> = {},
  type?: (page: ReturnType<typeof sectionPage>) => void
) {
  const page = sectionPage(id, { list: settingsListPage() })
  const state = { ...page.state(), loaded: true, ...next }
  page.form.mount()
  type?.(page)
  return draw(<SectionForm id={id} page={{ ...page, state: () => state }} />)
}

describe("the list", () => {
  test("on the server it says that it loads", () => {
    const html = draw(<SettingsSections />)
    expect(html).toContain("Loading settings")
    expect(html).not.toMatch(/\sstyle=/)
  })

  test("each section is a link, with what waits for it", () => {
    const html = list({ settings: { ...NOTHING, goals: GOALS } })
    for (const { id, title } of SECTIONS) {
      expect(html).toContain(`href="/more/settings/${id}"`)
      expect(html).toContain(title)
    }
    expect(html).toContain("1 of 6 set")
    expect(html).toContain("$1 a month")
    expect(html.match(/Not set/g)).toHaveLength(5)
  })

  test("that didn't come", () => {
    const html = list({ failed: true })
    expect(html).toContain("Settings didn’t load.")
    expect(html).not.toContain("Loading settings")
  })
})

describe("a section", () => {
  test("on the server it says that it loads", () => {
    const html = draw(<SectionForm id="identity" />)
    expect(html).toContain("Loading")
    expect(html).not.toMatch(/\sstyle=/)
  })

  test.each(SECTIONS)("$title: a label for every field", ({ id, fields }) => {
    const html = section(id)
    for (const { key, label } of fields) {
      expect(html).toContain(`for="field-fields.${key}"`)
      expect(html).toContain(label)
    }
    // Nothing to save yet.
    expect(html).not.toContain(">Save<")
  })

  test("that didn't come", () => {
    const html = section("goals", { loaded: false, failed: true })
    expect(html).toContain("Settings didn’t load.")
    expect(html).toContain("Try again")
  })

  const typed = (page: ReturnType<typeof sectionPage>) =>
    page.form.setFieldValue("fields.first", "3000")

  test("something typed can be saved, or not without a connection", () => {
    expect(section("goals", {}, typed)).toContain(">Save<")
    const offline = section("goals", { offline: true }, typed)
    expect(offline).toContain("Saving needs a connection.")
    expect(section("goals", { busy: true }, typed)).toContain("Saving…")
  })

  test("what came of it: good news go once you type again", () => {
    const said = { text: "Saved", isError: false }
    expect(section("goals", { said })).toContain("Saved")
    expect(section("goals", { said }, typed)).not.toContain("Saved")
    const problem = { text: "It wasn’t saved. Try again.", isError: true }
    const html = section("goals", { said: problem }, typed)
    expect(html).toContain(problem.text)
    const signedOut = { ...problem, signIn: "/sign-in" }
    expect(section("goals", { said: signedOut }, typed)).toMatch(
      /href="\/sign-in" target="_blank"/
    )
  })

  test("changed on another device: only what isn't the same", () => {
    const theirs = draftOf("goals", {
      monthlyTargetsCents: [400_000],
    })
    const html = section("goals", { conflict: { theirs, version: 2 } }, typed)
    expect(html).toContain("4,000")
    expect(html).toContain("3000")
    expect(html.match(/Other device/g)).toHaveLength(1)
    // Pick one first.
    expect(html).not.toContain(">Save<")
  })

  test("hours that get in each other's way", () => {
    const html = section("schedule", {}, ({ form }) => {
      const hours = { quietStart: "22:00", quietEnd: "10:00" }
      const send = { sendStart: "09:00", sendEnd: "17:00" }
      const fields = { timeZone: "UTC", ...hours, ...send }
      form.setFieldValue("fields", fields)
    })
    expect(html).toContain("The send window overlaps quiet hours.")
  })

  test("offers, one of them taken out", () => {
    const html = section("offers", {}, ({ form }) =>
      form.setFieldValue("offers", [
        { ...newOffer(), name: "Speed fix" },
        { ...newOffer(), isRemoved: true },
        newOffer(),
      ])
    )
    expect(html).toContain('aria-label="Move Speed fix down"')
    expect(html).toContain('aria-label="Remove the new offer"')
    expect(html).toContain("New offer removed")
    expect(html).not.toContain("No offers yet")
  })

  test("the switch, and what the preview makes of it", () => {
    const html = section("company", {}, ({ form }) =>
      form.setFieldValue("fields.isPastClient", "yes")
    )
    expect(html).toMatch(/<input[^>]*isPastClient[^>]*checked/)
    expect(html).toContain("Also a past client.")
  })
})

test("the preview says when it doesn't know the rest", () => {
  expect(section("legal")).toContain("The signature didn’t load")
  const list = settingsListPage()
  list.put(NOTHING)
  const page = sectionPage("identity", { list })
  expect(draw(<SectionForm id="identity" page={page} />)).toContain(
    "No signature yet"
  )
})

test("the address names a section, or there is no such page", () => {
  expect(SECTIONS.map(({ id }) => id)).toEqual(Object.keys(TITLES))
  expect(isSection("legal")).toBe(true)
  expect(isSection("toString")).toBe(false)
})
