import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test"
import { commands, page as screen, userEvent } from "vite-plus/test/browser"
import {
  axeBoth,
  cutOff,
  inTheme,
  render,
  wallpaperReady,
  withLargeText,
  worstContrast,
} from "#test/browser/harness.ts"
import { STATES, type StateName } from "#test/support/costs-view.ts"
import { costsPage, type CostsState } from "./costs-page.ts"
import CostsScreen from "./costs-screen.tsx"

// DN-25: how Costs looks. What each tap does: costs-page.test.ts.
afterEach(async () => {
  vi.restoreAllMocks()
  await commands.emulateMedia({ reducedMotion: "no-preference" })
  await inTheme("light")
})
beforeEach(() => screen.viewport(412, 1800))

const draw = (page: ReturnType<typeof costsPage>) =>
  render(
    <div className="relative flex flex-col gap-3 p-4">
      <h1>Costs</h1>
      <CostsScreen page={page} />
    </div>
  )

function open(name: StateName) {
  const page = costsPage()
  const state = { ...page.state(), ...STATES[name] }
  const on = { ...page.on, submit: vi.fn<typeof page.on.submit>() }
  on.submit.mockImplementation((event) => event.preventDefault())
  const el = draw({ ...page, on, state: () => state, watch: () => () => {} })
  return { el, on }
}

test.each(Object.keys(STATES) as StateName[])(
  "%s: axe, and contrast as drawn",
  async (name) => {
    const { el } = open(name)
    await expect.element(screen.getByRole("heading").first()).toBeVisible()
    await commands.emulateMedia({ reducedMotion: "reduce" })
    expect(await axeBoth(el)).toEqual({ light: [], dark: [] })
    await wallpaperReady()
    for (const theme of ["light", "dark"] as const) {
      await inTheme(theme)
      const file = name.replaceAll(/\W+/g, "-")
      await screen.screenshot({
        path: `../../../../../.vitest/costs-${file}-${theme}.png`,
      })
    }
    // WCAG leaves out what can't be pressed. And a bar is no icon: it would be
    // measured against itself. What it says is in the text beside it.
    const off = '[aria-disabled="true"], :has(> :disabled), [data-slot="bar"]'
    for (const no of el.querySelectorAll(off)) no.toggleAttribute("hidden")
    for (const theme of ["light", "dark"] as const) {
      await inTheme(theme)
      expect(await worstContrast(el)).toBeGreaterThanOrEqual(4.5)
    }
  }
)

test("the field by keyboard: its name, its hint, and Enter saves", async () => {
  const { on } = open("not a cap")
  const field = screen.getByRole("textbox", {
    name: "Monthly cap, in dollars",
  })
  await expect
    .element(field)
    .toHaveAccessibleDescription(/^Up to \$1,000 a month\. AI stops before/)
  ;(field.element() as HTMLElement).focus()
  await userEvent.keyboard("{Enter}")
  expect(on.submit).toHaveBeenCalledOnce()
})

test("on a narrow phone with large text nothing is cut off", async () => {
  await screen.viewport(320, 1500)
  for (const name of ["ready", "changed elsewhere"] as const) {
    const { el } = open(name)
    await expect.element(screen.getByRole("heading").first()).toBeVisible()
    expect(el.scrollWidth).toBeLessThanOrEqual(el.clientWidth)
    await withLargeText(async () => {
      await screen.screenshot({
        path: `../../../../../.vitest/costs-${name.replaceAll(" ", "-")}-large.png`,
      })
      expect(cutOff(el)).toEqual([])
    })
  }
})

// That it is in the log: e2e/costs.spec.ts, on the real server.
test("a load that fails: said, reported, and there is a way on", async () => {
  const sent: string[] = []
  vi.spyOn(window, "fetch").mockImplementation(async (input, init) => {
    const isReport = input === "/api/client-errors"
    if (isReport) sent.push(init?.body as string)
    return new Response(null, { status: isReport ? 204 : 500 })
  })
  draw(costsPage())
  await expect
    .element(screen.getByRole("alert"))
    .toHaveTextContent("Costs didn’t load.")
  await expect
    .element(screen.getByRole("button", { name: "Try again" }))
    .toBeVisible()
  await vi.waitUntil(() => sent.length > 0)
  expect(JSON.parse(sent[0] ?? "")).toMatchObject({
    kind: "boundary",
    routeId: "/_app/more/costs",
  })
})

test("what is wrong is an alert only when the focus doesn't bring it", async () => {
  const page = costsPage()
  const state = { ...page.state(), ...STATES["not a cap"] }
  const aloud = {
    ...state,
    form: state.form && { ...state.form, aloud: 1 },
  }
  open("not a cap")
  await expect.element(screen.getByRole("textbox")).toBeVisible()
  expect(screen.getByRole("alert").elements()).toHaveLength(0)
  draw({ ...page, state: () => aloud, watch: () => () => {} })
  await expect.element(screen.getByRole("alert")).toBeVisible()
})

test("a first cap: the line that says so was there before", async () => {
  const page = costsPage()
  let state: CostsState = { ...page.state(), ...STATES["no cap"] }
  let changed = () => {}
  const el = draw({
    ...page,
    state: () => state,
    watch: () => () => {},
    subscribe: (listener) => {
      changed = listener
      return () => {}
    },
  })
  await expect
    .element(screen.getByRole("button", { name: "Set a cap" }))
    .toBeVisible()
  const lines = [...el.querySelectorAll("output")]
  state = { ...state, ...STATES.ready, said: "The cap is $60 now." }
  changed()
  const said = screen.getByText("The cap is $60 now.")
  await expect.element(said).toBeInTheDocument()
  expect(lines).toContain(said.element())
})

test("on the way to 75 there is a 7: seen, and not read out", async () => {
  const page = costsPage()
  let state: CostsState = { ...page.state(), ...STATES["set the cap"] }
  let changed = () => {}
  const type = (text: string) => {
    state = { ...state, form: state.form && { ...state.form, text } }
    changed()
  }
  const el = draw({
    ...page,
    state: () => state,
    watch: () => () => {},
    subscribe: (listener) => {
      changed = listener
      return () => {}
    },
  })
  const seen = () => el.querySelector("#costs-cap-pauses")?.textContent
  const heard = () =>
    [...el.querySelectorAll("output")].map((one) => one.textContent).join("")
  await expect.element(screen.getByRole("textbox")).toBeVisible()
  const everHeard: string[] = []
  const watcher = new MutationObserver(() => everHeard.push(heard()))
  watcher.observe(el, { subtree: true, childList: true, characterData: true })
  type("7")
  await vi.waitUntil(seen)
  type("75")
  await vi.waitUntil(() => !seen())
  await new Promise((resolve) => setTimeout(resolve, 1200))
  watcher.disconnect()
  expect(everHeard.join()).not.toContain("AI pauses")
  type("7")
  await vi.waitUntil(() => heard().includes("AI pauses"), 3000)
  await expect
    .element(screen.getByRole("button", { name: "Save cap" }))
    .toHaveAccessibleDescription(/AI pauses as soon as you save/)
})
