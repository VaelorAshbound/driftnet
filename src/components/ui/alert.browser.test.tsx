import { WarningCircleIcon, WifiSlashIcon } from "@phosphor-icons/react"
import { afterEach, describe, expect, test } from "vite-plus/test"
import {
  axeBoth,
  inTheme,
  render,
  slot,
  wallpaperReady,
  worstContrast,
} from "#test/browser/harness.ts"
import { Alert, AlertAction, AlertDescription, AlertTitle } from "./alert"
import { Button } from "./button"

// DN-13 T7: the offline bar and the error card (screens.md, shared
// states). Offline: a calm solid bar, announced politely, with Try now.
// Error: what failed in plain words, and Retry. tokens.md: a solid
// surface (--glass-solid: no glass, so no blur to pay for), radius xl and
// 16px padding as a card, the title in the heading role, the description
// in body. The plan: a short button label in the action slot stays on one
// line beside long text at 320px.
function Banners() {
  return (
    <div className="flex w-80 flex-col gap-3 p-4">
      <Alert polite>
        <WifiSlashIcon />
        <AlertTitle>Offline.</AlertTitle>
        <AlertDescription>
          Showing what was loaded at 14:05. Changes wait until you're back.
        </AlertDescription>
        <AlertAction>
          <Button size="sm" variant="outline">
            Try now
          </Button>
        </AlertAction>
      </Alert>
      <Alert variant="destructive">
        <WarningCircleIcon />
        <AlertTitle>Leads didn't load</AlertTitle>
        <AlertDescription>The search service didn't answer.</AlertDescription>
      </Alert>
    </div>
  )
}

afterEach(async () => {
  await inTheme("light")
})

function colourOf(className: string, property: "color" | "backgroundColor") {
  const probe = document.createElement("div")
  probe.className = className
  document.body.appendChild(probe)
  const value = getComputedStyle(probe)[property]
  probe.remove()
  return value
}

describe("Alert", () => {
  test("a solid card: --glass-solid, radius xl, 16px padding, the tokens' type", () => {
    const alert = slot(render(<Banners />), "alert")
    const style = getComputedStyle(alert)
    expect({
      fill: style.backgroundColor,
      radius: style.borderRadius,
      padding: style.padding,
      blur: style.backdropFilter,
    }).toEqual({
      fill: colourOf("bg-glass-solid", "backgroundColor"),
      radius: "22.4px",
      padding: "16px",
      blur: "none",
    })
    const title = getComputedStyle(slot(alert, "alert-title"))
    expect([title.fontSize, title.fontWeight]).toEqual(["17px", "650"])
    expect(getComputedStyle(slot(alert, "alert-description")).fontSize).toBe(
      "16px"
    )
  })

  test("a short button beside long text stays on one line at 320px", () => {
    const alert = slot(render(<Banners />), "alert")
    const button = alert.querySelector("button")
    if (!button) throw new Error("no button")
    const range = document.createRange()
    range.selectNodeContents(button)
    const lines = new Set([...range.getClientRects()].map((r) => r.top)).size
    const text = slot(alert, "alert-description").getBoundingClientRect()
    expect({
      lines,
      beside: button.getBoundingClientRect().left >= text.right,
    }).toEqual({ lines: 1, beside: true })
  })

  test("the error card's title and icon are --destructive", () => {
    const alerts = render(<Banners />).querySelectorAll<HTMLElement>(
      '[data-slot="alert"]'
    )
    const error = alerts[1]
    if (!error) throw new Error("no error card")
    const red = colourOf("text-destructive", "color")
    expect([
      getComputedStyle(slot(error, "alert-title")).color,
      getComputedStyle(error.querySelector("svg") as SVGElement).color,
    ]).toEqual([red, red])
  })

  test.each(["light", "dark"] as const)(
    "%s: every word and icon holds 4.5:1",
    async (theme) => {
      await inTheme(theme)
      await wallpaperReady()
      const el = render(<Banners />)
      for (const alert of el.querySelectorAll<HTMLElement>(
        '[data-slot="alert"]'
      ))
        expect(await worstContrast(alert)).toBeGreaterThanOrEqual(4.5)
    }
  )

  test("axe passes in both themes", async () => {
    expect(await axeBoth(render(<Banners />))).toEqual({ light: [], dark: [] })
  })
})
