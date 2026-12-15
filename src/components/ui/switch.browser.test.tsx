import { afterEach, describe, expect, test } from "vite-plus/test"
import { commands, userEvent } from "vite-plus/test/browser"
import {
  axeBoth,
  edgeContrast,
  failuresInStates,
  inTheme,
  render,
  wallpaperReady,
  type State,
} from "#test/browser/harness.ts"
import { Switch } from "./switch"

// DN-13 T6: the switch is the native checkbox with the `switch` attribute
// (the plan: Base UI's Switch renders a hidden input with a style
// attribute, which the CSP blocks in server HTML). tokens.md: round, the
// chosen side --brand, an --input edge on the unchosen track, 44px to tap,
// the thumb moves on --duration-move and --ease-drawer, not under reduced
// motion.
const SURFACES = ["glass", "bg-glass-solid", "bg-background"] as const
type Surface = (typeof SURFACES)[number]

function row(
  surface: Surface = "glass",
  props: React.ComponentProps<typeof Switch> = {}
) {
  const inner = (
    <div className="flex items-center gap-3">
      <Switch id="s" {...props} />
      <label htmlFor="s" className="text-body-strong text-foreground">
        Push for replies
      </label>
    </div>
  )
  const el = render(
    surface === "glass" ? (
      <div className="p-4">
        <div className="glass rounded-xl p-4">{inner}</div>
      </div>
    ) : (
      <div className={`p-4 ${surface}`}>{inner}</div>
    )
  )
  const control = el.querySelector<HTMLInputElement>("#s")
  if (!control) throw new Error("no switch drawn")
  return { el, control }
}

function states(): State[] {
  return [
    { name: "rest" },
    {
      name: "focus",
      enter: async () => {
        ;(document.activeElement as HTMLElement | null)?.blur()
        await userEvent.tab()
      },
      leave: () => (document.activeElement as HTMLElement | null)?.blur(),
    },
  ]
}

afterEach(async () => {
  await commands.emulateMedia({
    contrast: "no-preference",
    reducedMotion: "no-preference",
  })
  await inTheme("light")
})

describe.each(SURFACES)("Switch on %s", (surface) => {
  test.each([false, true])(
    "on=%s: the label reads at 4.5:1 and axe passes, at rest and focused",
    async (on) => {
      const { el } = row(surface, { defaultChecked: on })
      if (surface === "glass") await wallpaperReady()
      expect(await failuresInStates(el, el, states())).toEqual([])
    }
  )

  test.each([false, true])(
    "on=%s: the track's edge measures 3:1, by day and at night",
    async (on) => {
      const { el, control } = row(surface, { defaultChecked: on })
      if (surface === "glass") await wallpaperReady()
      const measured: number[] = []
      for (const theme of ["light", "dark"] as const) {
        await inTheme(theme)
        measured.push(await edgeContrast(control, el))
      }
      expect(Math.min(...measured)).toBeGreaterThanOrEqual(3)
    }
  )
})

describe("Switch's behaviour and look (tokens.md)", () => {
  test("a native checkbox with the switch role, named by its label", () => {
    const { control } = row()
    expect({
      type: control.type,
      switch: control.hasAttribute("switch"),
      role: control.getAttribute("role"),
      name: control.labels?.[0]?.textContent,
    }).toEqual({
      type: "checkbox",
      switch: true,
      role: "switch",
      name: "Push for replies",
    })
  })

  test("Space turns it on and off; a tap on the label too", async () => {
    const { el, control } = row()
    await userEvent.tab()
    await userEvent.keyboard(" ")
    const afterSpace = control.checked
    await userEvent.click(el.querySelector("label") ?? control)
    expect([afterSpace, control.checked]).toEqual([true, false])
  })

  test("the chosen side is --brand, its thumb --brand-foreground", async () => {
    const { control } = row("glass", { defaultChecked: true })
    const seen: string[][] = []
    for (const theme of ["light", "dark"] as const) {
      await inTheme(theme)
      seen.push([
        getComputedStyle(control).backgroundColor,
        getComputedStyle(control, "::before").backgroundColor,
      ])
    }
    // --brand #64459c / #cdbfff, --brand-foreground #fff / #111216.
    expect(seen).toEqual([
      ["rgb(100, 69, 156)", "rgb(255, 255, 255)"],
      ["rgb(205, 191, 255)", "rgb(17, 18, 22)"],
    ])
  })

  test("round, 52 × 32, and a 44px tap target", () => {
    const { control } = row()
    const box = control.getBoundingClientRect()
    const hit = getComputedStyle(control, "::after")
    expect({
      size: [box.width, box.height],
      round: parseFloat(getComputedStyle(control).borderTopLeftRadius) >= 16,
      hit: [parseFloat(hit.top), parseFloat(hit.bottom)],
    }).toEqual({ size: [52, 32], round: true, hit: [-6, -6] })
  })

  test("the thumb moves on --duration-move and --ease-drawer", () => {
    const { control } = row()
    const thumb = getComputedStyle(control, "::before")
    expect([
      thumb.transitionProperty,
      thumb.transitionDuration,
      thumb.transitionTimingFunction,
    ]).toEqual(["translate", "0.3s", "cubic-bezier(0.32, 0.72, 0, 1)"])
  })

  test("under reduced motion the thumb jumps; only colour fades", async () => {
    await commands.emulateMedia({ reducedMotion: "reduce" })
    const { control } = row()
    expect(getComputedStyle(control, "::before").transitionDuration).toBe("0s")
  })

  test("focus: a 2px outline in --ring over a 2px --ring-offset band", async () => {
    const { control } = row()
    await userEvent.tab()
    const style = getComputedStyle(control)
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

  test("disabled: half opacity, axe clean", async () => {
    const { el, control } = row("glass", { disabled: true })
    expect(getComputedStyle(control).opacity).toBe("0.5")
    expect(await axeBoth(el)).toEqual({ light: [], dark: [] })
  })

  test("more contrast: the edge is 2px foreground", async () => {
    await commands.emulateMedia({ contrast: "more" })
    const { control } = row()
    const style = getComputedStyle(control)
    expect([style.borderTopWidth, style.borderTopColor]).toEqual([
      "2px",
      "rgb(17, 18, 22)",
    ])
  })
})
