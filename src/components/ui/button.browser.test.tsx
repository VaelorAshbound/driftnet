import { PaperPlaneTiltIcon } from "@phosphor-icons/react"
import { afterEach, describe, expect, test } from "vite-plus/test"
import { commands, userEvent } from "vite-plus/test/browser"
import {
  axeBoth,
  inTheme,
  render,
  worstContrast,
  type ThemeName,
} from "#test/browser/harness.ts"
import { Button } from "./button"

// DN-13 T4: every variant in every state, by day and at night, on the page
// background and on solid glass (tokens.md, States and Contrast). Text
// needs 4.5:1: the label is 15px, not large text.
const VARIANTS = [
  "default",
  "secondary",
  "outline",
  "ghost",
  "destructive",
  "link",
] as const
const SURFACES = ["bg-background", "bg-glass-solid"] as const
const THEMES: ThemeName[] = ["light", "dark"]
const SELECTOR = "[data-slot=button]"

type State = "rest" | "hover" | "focus" | "pressed"

async function enter(state: State, button: HTMLElement) {
  if (state === "hover") await userEvent.hover(button)
  if (state === "focus") await userEvent.tab()
  if (state === "pressed") await commands.pressDown(SELECTOR)
}

async function leave(state: State, button: HTMLElement) {
  if (state === "hover") await userEvent.unhover(button)
  if (state === "focus") button.blur()
  if (state === "pressed") await commands.release()
}

function the(el: HTMLElement): HTMLElement {
  const button = el.querySelector<HTMLElement>(SELECTOR)
  if (!button) throw new Error("no button drawn")
  return button
}

afterEach(async () => {
  await commands.release()
  await commands.emulateMedia({
    forcedColors: "none",
    contrast: "no-preference",
    reducedMotion: "no-preference",
  })
  await inTheme("light")
})

describe.each(SURFACES)("Button on %s", (surface) => {
  test.each(VARIANTS)(
    "%s reads at 4.5:1 and passes axe at rest, hover, focus and pressed",
    async (variant) => {
      const el = render(
        <div className={`p-4 ${surface}`}>
          <Button variant={variant}>
            <PaperPlaneTiltIcon data-icon="inline-start" />
            Send draft
          </Button>
        </div>
      )
      const button = the(el)
      const failures: string[] = []
      for (const state of ["rest", "hover", "focus", "pressed"] as const) {
        await enter(state, button)
        for (const theme of THEMES) {
          await inTheme(theme)
          const ratio = await worstContrast(button)
          if (ratio < 4.5)
            failures.push(`${state} ${theme}: ${ratio.toFixed(2)}`)
        }
        const found = await axeBoth(el)
        for (const theme of THEMES)
          for (const line of found[theme])
            failures.push(`${state} ${theme}: ${line}`)
        await leave(state, button)
        await inTheme("light")
      }
      expect(failures).toEqual([])
    }
  )
})

describe("Button's shape and states (tokens.md)", () => {
  test("round, 48px tall, the label type, a 20px icon", () => {
    const button = the(
      render(
        <div>
          <Button>
            <PaperPlaneTiltIcon data-icon="inline-start" />
            Send draft
          </Button>
        </div>
      )
    )
    const style = getComputedStyle(button)
    const icon = button.querySelector("svg")?.getBoundingClientRect()
    expect({
      height: button.getBoundingClientRect().height,
      round: parseFloat(style.borderTopLeftRadius) >= 24,
      size: style.fontSize,
      weight: style.fontWeight,
      icon: icon && [icon.width, icon.height],
    }).toEqual({
      height: 48,
      round: true,
      size: "15px",
      weight: "650",
      icon: [20, 20],
    })
  })

  test("sizes: never under the 44px touch target", () => {
    const el = render(
      <div className="flex gap-2">
        <Button size="sm">Small</Button>
        <Button size="icon" aria-label="Send">
          <PaperPlaneTiltIcon />
        </Button>
        <Button size="icon-sm" aria-label="Send">
          <PaperPlaneTiltIcon />
        </Button>
      </div>
    )
    const boxes = [...el.querySelectorAll(SELECTOR)].map((b) => {
      const box = b.getBoundingClientRect()
      const icon = b.querySelector("svg")?.getBoundingClientRect()
      return [box.width >= 44, box.height, icon?.width ?? null]
    })
    expect(boxes).toEqual([
      [true, 44, null],
      [true, 48, 24],
      [true, 44, 24],
    ])
  })

  test("pressed: scales to 0.97, not shadcn's 1px drop", async () => {
    const button = the(
      render(
        <div>
          <Button>Send draft</Button>
        </div>
      )
    )
    await commands.pressDown(SELECTOR)
    await Promise.all(button.getAnimations().map((a) => a.finished))
    // Tailwind 4 scales with the `scale` property, not `transform`.
    expect(getComputedStyle(button).scale).toBe("0.97")
  })

  test("pressed under reduced motion: nothing moves", async () => {
    await commands.emulateMedia({ reducedMotion: "reduce" })
    const button = the(
      render(
        <div>
          <Button>Send draft</Button>
        </div>
      )
    )
    await commands.pressDown(SELECTOR)
    await Promise.all(button.getAnimations().map((a) => a.finished))
    expect(getComputedStyle(button).scale).toBe("none")
  })

  test("focus: a 2px outline in --ring over a 2px --ring-offset band", async () => {
    const button = the(
      render(
        <div>
          <Button>Send draft</Button>
        </div>
      )
    )
    await userEvent.tab()
    const style = getComputedStyle(button)
    // --ring #64459c and --ring-offset #fff by day.
    expect({
      outline: [style.outlineStyle, style.outlineWidth, style.outlineOffset],
      color: style.outlineColor,
      band: style.boxShadow.includes("rgb(255, 255, 255) 0px 0px 0px 2px"),
    }).toEqual({
      outline: ["solid", "2px", "2px"],
      color: "rgb(100, 69, 156)",
      band: true,
    })
  })

  test("focus in forced colours: the outline is still drawn", async () => {
    await commands.emulateMedia({ forcedColors: "active" })
    const button = the(
      render(
        <div>
          <Button>Send draft</Button>
        </div>
      )
    )
    await userEvent.tab()
    const style = getComputedStyle(button)
    expect([style.outlineStyle, style.outlineWidth]).toEqual(["solid", "2px"])
  })

  test("more contrast: the outline variant's edge is 2px foreground", async () => {
    await commands.emulateMedia({ contrast: "more" })
    const button = the(
      render(
        <div>
          <Button variant="outline">Edit</Button>
        </div>
      )
    )
    const style = getComputedStyle(button)
    expect([style.borderTopWidth, style.borderTopColor]).toEqual([
      "2px",
      "rgb(17, 18, 22)",
    ])
  })

  test("disabled: half opacity, no pointer, axe clean", async () => {
    const el = render(
      <div className="p-4">
        <Button disabled>Send draft</Button>
      </div>
    )
    const style = getComputedStyle(the(el))
    expect([style.opacity, style.pointerEvents]).toEqual(["0.5", "none"])
    expect(await axeBoth(el)).toEqual({ light: [], dark: [] })
  })
})
