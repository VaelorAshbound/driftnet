import { flushSync } from "react-dom"
import { createRoot, type Root } from "react-dom/client"
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vite-plus/test"
import { page, userEvent } from "vite-plus/test/browser"
import { Toaster } from "#/components/ui/toast"
import { Route } from "#/routes/dev/kit"
import { THEME_KEY } from "#/lib/theme"
import {
  axeBoth,
  finished,
  frames,
  inTheme,
  slot,
  tabStops,
  wallpaperReady,
  worstContrast,
} from "./harness.ts"

// DN-13: /dev/kit, drawn as the route draws it (its own <main>, so not the
// harness's render). Dev only: e2e/built-worker.spec.ts checks the build.
let root: Root
let host: HTMLElement

beforeEach(() => {
  // Chrome 159 closes the tab when a view transition starts inside an
  // iframe while anything animates (the spinner, a fill fading in). Vitest
  // runs each test in an iframe; the app never runs in one, and Chrome 153,
  // 154 and 159 at the top level don't crash. So here the theme changes
  // without its crossfade (gotchas.md, "View transition in an iframe").
  Object.defineProperty(document, "startViewTransition", {
    value: undefined,
    configurable: true,
  })
  document.querySelector("main[data-harness]")?.remove()
  localStorage.removeItem(THEME_KEY)
  host = document.body.appendChild(document.createElement("div"))
  root = createRoot(host)
  const Page = Route.options.component
  if (!Page) throw new Error("the kit route draws nothing")
  // The root route draws the toasts (foundation/ui/toasts.tsx).
  flushSync(() =>
    root.render(
      <Toaster>
        <Page />
      </Toaster>
    )
  )
})

afterEach(async () => {
  Reflect.deleteProperty(document, "startViewTransition")
  root.unmount()
  host.remove()
  localStorage.removeItem(THEME_KEY)
  delete document.documentElement.dataset.surfaces
  await page.viewport(400, 869)
  await inTheme("light")
})

function control(id: string) {
  const found = host.querySelector<HTMLInputElement>(`#${id}`)
  if (!found) throw new Error(`no #${id} on the page`)
  return found
}

/** The theme radio for `value`. */
function themeChoice(value: string) {
  const found = host.querySelector<HTMLInputElement>(
    `input[name="kit-theme"][value="${value}"]`
  )
  if (!found) throw new Error(`no ${value} theme on the page`)
  return found
}

/** What a finger taps to choose the theme `value`: its segment. */
function themeLabel(value: string) {
  const label = themeChoice(value).labels?.[0]
  if (!label) throw new Error(`no label for the ${value} theme`)
  return label
}

/** What a screen reader reads after the control's name. */
function description(el: HTMLElement) {
  return (el.getAttribute("aria-describedby") ?? "")
    .split(" ")
    .map((id) => document.getElementById(id)?.textContent)
    .join(" ")
}

describe("/dev/kit", () => {
  test("no axe violations or incomplete results, in both themes", async () => {
    await wallpaperReady()
    expect(await axeBoth(document.body)).toEqual({ light: [], dark: [] })
  })

  test.each([
    ["light", "glass"],
    ["dark", "glass"],
    ["light", "solid"],
    ["dark", "solid"],
  ] as const)(
    "every text holds 4.5:1 on its card (%s, %s)",
    async (theme, surfaces) => {
      if (surfaces === "solid")
        document.documentElement.dataset.surfaces = "solid"
      // Tall enough for the longest card: a screenshot shows no more than
      // the screen.
      await page.viewport(400, 1600)
      await inTheme(theme)
      await wallpaperReady()
      // Disabled controls fade (WCAG 1.4.3 exempts them), and the measure
      // refuses faded text.
      for (const off of host.querySelectorAll("[data-disabled]")) off.remove()
      const low: string[] = []
      const cards = host.querySelectorAll<HTMLElement>(".glass")
      for (const card of cards) {
        const worst = await worstContrast(card)
        if (worst < 4.5)
          low.push(`${card.querySelector("h1, h2")?.textContent}: ${worst}`)
      }
      expect(cards.length).toBeGreaterThan(0)
      expect(low).toEqual([])
    }
  )

  test("at most 6 glass surfaces (tokens.md, the glass budget)", () => {
    const count = host.querySelectorAll(".glass").length
    expect(count).toBeGreaterThan(0)
    expect(count).toBeLessThanOrEqual(6)
  })

  test("fits a 320px wide screen without scrolling sideways", () => {
    host.style.width = "304px"
    const wide = [...host.querySelectorAll<HTMLElement>("main *")].filter(
      (el) => el.getBoundingClientRect().right > 304.5
    )
    expect(wide.map((el) => el.outerHTML.slice(0, 80))).toEqual([])
  })

  test("every field has a label, and its hint or error is read with it", () => {
    const fields = host.querySelectorAll<HTMLInputElement>(
      "input, textarea, select"
    )
    expect(fields.length).toBeGreaterThan(12)
    const unlabelled = [...fields].filter((f) => f.labels?.length !== 1)
    const unexplained = [...fields].filter(
      (f) => f.getAttribute("aria-invalid") === "true" && !description(f)
    )
    expect(unlabelled.map((f) => f.id)).toEqual([])
    expect(unexplained.map((f) => f.id)).toEqual([])
  })

  test("the theme is Auto · Day · Night, in a group named Theme", () => {
    const group = host.querySelector("#kit-theme")
    expect({
      group: group?.querySelector("legend")?.textContent,
      choices: [...(group?.querySelectorAll("input") ?? [])].map((radio) => [
        radio.labels?.[0]?.textContent,
        radio.checked,
      ]),
    }).toEqual({
      group: "Theme",
      choices: [
        ["Auto", true],
        ["Day", false],
        ["Night", false],
      ],
    })
  })

  test("the theme choice goes on the page and is kept", async () => {
    await userEvent.click(themeLabel("dark"))
    await expect
      .poll(() => document.documentElement.classList.contains("dark"))
      .toBe(true)
    expect(localStorage.getItem(THEME_KEY)).toBe("dark")
    expect(themeChoice("dark").checked).toBe(true)
  })

  test("shows the rows: Item, Separator, Skeleton, Progress, Spinner", () => {
    const slots = ["item", "item-separator", "progress", "spinner"].map(
      (slot) => host.querySelectorAll(`[data-slot=${slot}]`).length > 0
    )
    expect(slots).toEqual([true, true, true, true])
    const settings = page.getByRole("link", { name: /Settings/ }).element()
    expect(settings.closest(".glass")?.querySelector("h2")?.textContent).toBe(
      "Rows and switches"
    )
    expect(
      page.getByRole("progressbar", { name: "Daily AI budget" }).element()
    ).toHaveAttribute("aria-valuetext", "$23.40 of $60")
  })

  test("loading again: skeletons, then rows, and the status says each", async () => {
    const status = host.querySelector("[data-slot=loading-status]")
    const leads = host.querySelector<HTMLElement>("#kit-leads")
    expect([status?.textContent, leads?.getAttribute("aria-busy")]).toEqual([
      "",
      "false",
    ])
    await userEvent.click(page.getByRole("button", { name: "Load again" }))
    expect([
      status?.textContent,
      leads?.getAttribute("aria-busy"),
      leads?.querySelectorAll("[data-slot=skeleton]").length,
    ]).toEqual(["Loading leads", "true", 4])
    // The leads take 800ms; poll's own 1s would leave a busy runner 200ms.
    await expect
      .poll(() => status?.textContent, { timeout: 3000 })
      .toBe("Leads loaded.")
    expect([
      leads?.getAttribute("aria-busy"),
      leads?.querySelectorAll("[data-slot=skeleton]").length,
    ]).toEqual(["false", 0])
  })

  test("Load again keeps the keyboard's focus while it loads (A9)", async () => {
    const button = page.getByRole("button", { name: "Load again" }).element()
    ;(button as HTMLElement).focus()
    await userEvent.keyboard("{Enter}")
    const status = host.querySelector("[data-slot=loading-status]")
    expect([status?.textContent, document.activeElement]).toEqual([
      "Loading leads",
      button,
    ])
    // The leads take 800ms; poll's own 1s would leave a busy runner 200ms.
    await expect
      .poll(() => status?.textContent, { timeout: 3000 })
      .toBe("Leads loaded.")
    expect(document.activeElement).toBe(button)
  })

  test("the toast's Undo closes it", async () => {
    await userEvent.click(page.getByRole("button", { name: "Remove offer" }))
    await userEvent.click(page.getByRole("button", { name: "Undo" }))
    await expect
      .poll(() => document.querySelector("[data-slot=toast]"))
      .toBeNull()
  })

  test("from the page's end, Undo by keyboard: in view, and focus returns", async () => {
    const remove = [...host.querySelectorAll("button")].find(
      (button) => button.textContent === "Remove offer"
    )
    remove?.focus()
    window.scrollTo(0, document.documentElement.scrollHeight)
    await userEvent.keyboard("{Enter}")
    await expect
      .poll(() => document.querySelector("[data-slot=toast]"))
      .toBeTruthy()
    const toast = slot(document.body, "toast")
    await frames()
    await finished(toast)
    expect(remove?.getBoundingClientRect().bottom).toBeLessThanOrEqual(
      toast.getBoundingClientRect().top
    )
    await userEvent.tab()
    await userEvent.tab()
    expect(document.activeElement?.textContent).toBe("Undo")
    await userEvent.keyboard("{Enter}")
    await expect
      .poll(() => document.querySelector("[data-slot=toast]"))
      .toBeNull()
    expect(document.activeElement).toBe(remove)
  })

  test("a waiting toast leaves the edit sheet's buttons free", async () => {
    await userEvent.click(page.getByRole("button", { name: "Remove offer" }))
    await userEvent.click(page.getByRole("button", { name: "Edit offer" }))
    const popup = slot(document.body, "drawer-popup")
    await frames()
    await finished(popup)
    const covered = [...popup.querySelectorAll("button")].filter((button) => {
      const { x, y, width, height } = button.getBoundingClientRect()
      const drawn = document.elementFromPoint(x + width / 2, y + height / 2)
      return !button.contains(drawn)
    })
    expect(covered.map((button) => button.textContent)).toEqual([])
  })

  test("removing twice says so twice: each has its own toast", async () => {
    const remove = page.getByRole("button", { name: "Remove offer" })
    await userEvent.click(remove)
    await userEvent.click(remove)
    await expect
      .poll(() => document.querySelectorAll("[data-slot=toast]").length)
      .toBe(2)
  })

  test("a row's button says which lead it is for", async () => {
    await expect
      .element(page.getByRole("button", { name: "Snooze Example Studio Ltd" }))
      .toBeInTheDocument()
  })

  test("shows feedback: an empty state and two polite alerts", () => {
    const empty = host.querySelector("[data-slot=empty]")
    expect(empty?.closest(".glass")?.querySelector("h2")?.textContent).toBe(
      "Feedback and overlays"
    )
    const alerts = [...host.querySelectorAll("[data-slot=alert]")]
    expect(alerts.map((a) => a.getAttribute("role"))).toEqual([
      "status",
      "status",
    ])
  })

  test("Tab and Shift+Tab never leave the kit's sheet (A1)", async () => {
    await userEvent.click(page.getByRole("button", { name: "Edit offer" }))
    await expect
      .poll(() => document.querySelector("[data-slot=drawer-popup]"))
      .toBeTruthy()
    const sheet = slot(document.body, "drawer-popup")
    await frames()
    await finished(sheet)
    expect(await tabStops(sheet, 4)).toEqual({
      forward: ["Name", "Save", "Cancel", "Name"],
      backward: ["Cancel", "Save", "Name", "Cancel"],
    })
  })

  test("the dialog and the toast open from the kit", async () => {
    await userEvent.click(page.getByRole("button", { name: "Remove passkey" }))
    await expect
      .element(page.getByRole("alertdialog", { name: "Remove this passkey?" }))
      .toBeVisible()
    await userEvent.click(page.getByRole("button", { name: "Cancel" }))
    await userEvent.click(page.getByRole("button", { name: "Remove offer" }))
    await expect
      .poll(() => document.querySelector("[data-slot=toast]")?.textContent)
      .toContain("Offer removed.")
  })

  test("Solid surfaces turns every glass solid, and back", async () => {
    const card = host.querySelector(".glass")
    const blur = () => card && getComputedStyle(card).backdropFilter
    expect(blur()).toContain("blur")
    await userEvent.click(control("kit-solid"))
    expect(blur()).toBe("none")
    await userEvent.click(control("kit-solid"))
    expect(blur()).toContain("blur")
  })

  test("a refused theme says so, and the choice stays as it was", async () => {
    const refuse = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new DOMException("denied", "SecurityError")
      })
    try {
      await userEvent.click(themeLabel("dark"))
    } finally {
      refuse.mockRestore()
    }
    const group = host.querySelector<HTMLElement>("#kit-theme")
    expect(group && description(group)).toContain("doesn't let the page")
    expect([
      themeChoice("system").checked,
      themeChoice("dark").checked,
    ]).toEqual([true, false])
    expect(document.documentElement.classList.contains("dark")).toBe(false)
  })

  test("a wrong code: the error is read with the field, which takes focus", async () => {
    const code = control("kit-code")
    await userEvent.type(code, "123456")
    // The button, not Enter: Enter would leave focus in the field anyway.
    await userEvent.click(page.getByRole("button", { name: "Check the code" }))
    expect(code.getAttribute("aria-invalid")).toBe("true")
    expect(description(code)).toContain("That code didn't work")
    expect(document.activeElement).toBe(code)
  })

  test("the same error twice is a new alert, so it is announced again", async () => {
    const code = control("kit-code")
    await userEvent.type(code, "123456{Enter}")
    const first = document.getElementById("kit-code-error")
    await userEvent.keyboard("{Enter}")
    const second = document.getElementById("kit-code-error")
    expect(second?.textContent).toBe(first?.textContent)
    expect(second).not.toBe(first)
  })

  test("after a wrong code, typing replaces it", async () => {
    await userEvent.type(control("kit-code"), "123456{Enter}")
    await userEvent.keyboard("204816{Enter}")
    expect(host.querySelector("output")?.textContent).toBe("Code accepted.")
  })

  test("the right code twice is said twice: the words are new each time", async () => {
    const output = host.querySelector("output")
    await userEvent.type(control("kit-code"), "204816{Enter}")
    const once = output?.firstChild
    await userEvent.click(page.getByRole("button", { name: "Check the code" }))
    expect(output?.textContent).toBe("Code accepted.")
    expect(output?.firstChild).not.toBe(once)
  })

  test("the answer's place is there before the answer, to be announced", () => {
    const output = host.querySelector("output")
    expect([output?.textContent, output?.checkVisibility()]).toEqual(["", true])
  })

  test("nothing is announced as the page opens", () => {
    expect(host.querySelectorAll("[role=alert]")).toHaveLength(0)
  })

  test("a short code says how many digits it needs", async () => {
    const code = control("kit-code")
    await userEvent.type(code, "2048{Enter}")
    expect(description(code)).toContain("Enter all 6 digits")
  })

  test("the right code after a wrong one clears the error and says so", async () => {
    const code = control("kit-code")
    await userEvent.type(code, "123456{Enter}")
    await userEvent.clear(code)
    await userEvent.type(code, "204816{Enter}")
    expect(code.getAttribute("aria-invalid")).not.toBe("true")
    expect(host.querySelector("output")?.textContent).toBe("Code accepted.")
  })
})
