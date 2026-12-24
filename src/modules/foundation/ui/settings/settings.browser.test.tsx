import { RouterContextProvider } from "@tanstack/react-router"
import type { ReactNode } from "react"
import { afterEach, beforeEach, expect, test } from "vite-plus/test"
import { commands, page as screen, userEvent } from "vite-plus/test/browser"
import {
  axeBoth,
  inTheme,
  render,
  wallpaperReady,
  worstContrast,
} from "#test/browser/harness.ts"
import { anyRouter } from "#test/support/any-router.ts"
import type { Id } from "#/lib/ids.ts"
import type { Settings } from "../../contract.ts"
import type { callApi } from "../rpc-call.ts"
import SectionForm from "./section-form.tsx"
import { sectionPage } from "./section-page.ts"
import type { SectionId } from "./sections.ts"
import SettingsSections from "./settings-list.tsx"
import { settingsListPage } from "./settings-list-page.ts"

// DN-22: how Settings looks, and where the focus goes. What each answer
// does: section-page.test.ts.
afterEach(async () => {
  await commands.emulateMedia({ reducedMotion: "no-preference" })
  await inTheme("light")
})
beforeEach(() => screen.viewport(412, 2000))

const offer = (offerId: string, name: string) => ({
  offerId: offerId as Id<"Offer">,
  name,
  priceCents: { min: 100, max: 200 },
  days: { min: 1, max: 2 },
})
const NOTHING: Settings = {
  identity: { value: null, version: 0 },
  company: { value: null, version: 0 },
  offers: { value: null, version: 0 },
  goals: { value: null, version: 0 },
  schedule: { value: null, version: 0 },
  isLegalNameSet: false,
}
const ALL: Settings = {
  identity: {
    version: 1,
    value: {
      publicName: "Vaelor Ashbound",
      brand: "RuntimeDrift",
      portfolioUrl: "https://runtimedrift.dev",
      teamUrl: "",
      signature: "Vaelor Ashbound\nRuntimeDrift",
    },
  },
  company: {
    version: 1,
    value: {
      registeredName: "Example Studio Ltd",
      postalAddress: {
        street: "12 Harbour Row",
        town: "Larkhaven",
        postcode: "",
        country: "Exampleland",
      },
      teamLine: "Working with Example Studio.",
      isPastClient: true,
    },
  },
  offers: {
    version: 1,
    value: { items: [offer("a", "Speed fix"), offer("b", "Care plan")] },
  },
  goals: { version: 1, value: { monthlyTargetsCents: [100, 200] } },
  schedule: {
    version: 1,
    value: {
      timeZone: "UTC",
      quietHours: { start: "22:00", end: "09:30" },
      sendWindow: { start: "09:00", end: "17:00" },
    },
  },
  isLegalNameSet: true,
}

/** A server with these settings, and what the test draws. */
function open(
  settings: Settings,
  draw: (api: typeof callApi) => ReactNode,
  works = true
) {
  const server = { settings, works, conflict: false }
  const ours = {
    settings: {
      get: async () => server.settings,
      update: async () => ({ version: 2 }),
    },
    legal: {
      get: async () => ({ legalName: "Jordan Sample", version: 1 }),
      update: async () => ({ version: 2 }),
    },
  }
  const api = (async (ask: Parameters<typeof callApi>[0]) => {
    if (!server.works) return { kind: "failed" }
    const value = (await ask(ours as never)) as object
    if ("version" in value && !("legalName" in value) && server.conflict)
      return { kind: "conflict" }
    return { kind: "done", value }
  }) as typeof callApi
  const first = render(
    <RouterContextProvider router={anyRouter()}>
      <div className="relative flex flex-col gap-3 p-4">
        <h1>Settings</h1>
        {draw(api)}
      </div>
    </RouterContextProvider>
  )
  return { el: first.parentElement as HTMLElement, server }
}

const section = (id: SectionId, settings = ALL, works = true) =>
  open(
    settings,
    (api) => (
      <SectionForm
        id={id}
        page={sectionPage(id, { api, list: settingsListPage({ api }) })}
      />
    ),
    works
  )
const list = (settings: Settings) =>
  open(settings, (api) => <SettingsSections page={settingsListPage({ api })} />)

const button = (name: string) =>
  screen.getByRole("button", { name, exact: true })
const field = (name: string | RegExp) =>
  screen.getByRole("textbox", { name, exact: true })

async function looksRight(el: HTMLElement, name: string) {
  await commands.emulateMedia({ reducedMotion: "reduce" })
  expect(await axeBoth(el)).toEqual({ light: [], dark: [] })
  await wallpaperReady()
  for (const theme of ["light", "dark"] as const) {
    await inTheme(theme)
    await screen.screenshot({
      path: `../../../../../.vitest/settings-${name}-${theme}.png`,
    })
  }
  // Not measured: a button that can't be pressed (WCAG leaves those out),
  // and a time field, which the harness can't read: it is drawn as the
  // other fields are.
  const left = '[aria-disabled="true"], input[type="time"]'
  for (const no of el.querySelectorAll<HTMLElement>(left)) no.hidden = true
  for (const theme of ["light", "dark"] as const) {
    await inTheme(theme)
    expect(await worstContrast(el)).toBeGreaterThanOrEqual(4.5)
  }
}

test("the list, half set: axe, and contrast as drawn", async () => {
  const { el } = list({ ...NOTHING, identity: ALL.identity })
  await expect
    .element(screen.getByText("1 of 6 set", { exact: true }))
    .toBeVisible()
  await expect.element(screen.getByRole("link").first()).toBeVisible()
  await looksRight(el, "list")
})

test("all set: nothing asks for more", async () => {
  list(ALL)
  await expect
    .element(screen.getByText("Example Studio Ltd · Larkhaven"))
    .toBeVisible()
  expect(screen.getByRole("progressbar").query()).toBeNull()
  expect(screen.getByText("Not set").query()).toBeNull()
})

test.each([
  "identity",
  "legal",
  "company",
  "offers",
  "goals",
  "schedule",
] as const)("%s: axe, and contrast as drawn", async (id) => {
  const { el } = section(id)
  await expect.element(screen.getByRole("textbox").first()).toBeVisible()
  // Everything that can be on it, the preview unfolded.
  for (const fold of el.querySelectorAll("details")) fold.open = true
  await looksRight(el, id)
})

test("no offers yet, and the first one", async () => {
  const { el } = section("offers", NOTHING)
  await expect.element(screen.getByText(/^No offers yet/)).toBeVisible()
  expect(button("Save").query()).toBeNull()
  await button("Add an offer").click()
  await expect.element(field("Name")).toHaveFocus()
  await button("Save").click()
  await expect.element(field("Name")).toHaveFocus()
  await expect
    .element(field("Name"))
    .toHaveAccessibleDescription("Give the offer a name.")
  await looksRight(el, "offer-errors")
})

test("offers move and go with the focus on their buttons", async () => {
  section("offers")
  await button("Move Care plan up").click()
  // It is the first now: its button does nothing more, but keeps the focus.
  await expect.element(button("Move Care plan up")).toHaveFocus()
  await button("Remove Speed fix").click()
  await expect.element(button("Undo, keep Speed fix")).toHaveFocus()
  await button("Undo, keep Speed fix").click()
  await expect.element(button("Remove Speed fix")).toHaveFocus()
})

test("Save goes to the first field with a message, then to Saved", async () => {
  section("identity")
  await field("Brand").fill("")
  await button("Save").click()
  await expect.element(field("Brand")).toHaveFocus()
  await expect
    .element(field("Brand"))
    .toHaveAccessibleDescription("Enter the brand.")
  await field("Brand").fill("Drift")
  await button("Save").click()
  await expect.element(screen.getByText("Saved")).toHaveFocus()
  expect(button("Save").query()).toBeNull()
})

test("changed on another device: both, side by side", async () => {
  const { el, server } = section("identity")
  await field("Brand").fill("Mine")
  server.conflict = true
  await button("Save").click()
  await expect
    .element(
      screen.getByRole("heading", {
        name: "This section changed on another device",
      })
    )
    .toHaveFocus()
  const both = [...el.querySelectorAll("dl")].map((row) => row.innerText)
  expect(both).toEqual(["Other device\nRuntimeDrift\nYours\nMine"])
  await looksRight(el, "conflict")
  server.conflict = false
  await button("Use theirs").click()
  await expect
    .element(screen.getByText("Now it is as on your other device."))
    .toHaveFocus()
  await expect.element(field("Brand")).toHaveValue("RuntimeDrift")
})

test("the preview follows the typing", async () => {
  const { el } = section("company")
  await expect.element(field("Town")).toBeVisible()
  for (const fold of el.querySelectorAll("details")) fold.open = true
  await field("Town").fill("Newtown")
  await expect
    .element(screen.getByText(/12 Harbour Row, Newtown, Exampleland/).first())
    .toBeVisible()
})

test("a section that didn't come, and then did", async () => {
  const { server } = section("goals", ALL, false)
  await expect.element(button("Try again")).toBeVisible()
  await button("Try again").click()
  await expect.element(button("Try again")).toHaveFocus()
  server.works = true
  await button("Try again").click()
  await expect.element(screen.getByRole("textbox").first()).toBeVisible()
})

test.each(["list", "company", "offers", "schedule"] as const)(
  "%s at 320px: nothing sticks out",
  async (what) => {
    await screen.viewport(320, 1800)
    if (what === "list") list(ALL)
    else section(what)
    const first =
      what === "list" ? screen.getByRole("link") : screen.getByRole("textbox")
    await expect.element(first.first()).toBeVisible()
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320)
  }
)

test("Enter in a field, and it isn't saved: the focus is on why", async () => {
  const { server } = section("identity")
  await field("Brand").fill("Drift")
  server.works = false
  await userEvent.keyboard("{Enter}")
  await expect
    .element(screen.getByText("It wasn’t saved. Try again."))
    .toHaveFocus()
  await expect.element(field("Brand")).toHaveValue("Drift")
})

test("a list that didn't come, twice: the focus stays on Try again", async () => {
  const { server } = open(
    ALL,
    (api) => <SettingsSections page={settingsListPage({ api })} />,
    false
  )
  await button("Try again").click()
  await expect.element(button("Try again")).toHaveFocus()
  server.works = true
  await button("Try again").click()
  await expect.element(screen.getByRole("link").first()).toBeVisible()
})
