import { afterEach, describe, expect, test } from "vite-plus/test"
import { commands, userEvent } from "vite-plus/test/browser"
import {
  axeBoth,
  edgeContrast,
  failuresInStates,
  inTheme,
  pointContrast,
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

const SHOWN: [string, React.ComponentProps<typeof Switch>][] = [
  ["off", {}],
  ["on", { defaultChecked: true }],
  ["invalid, off", { "aria-invalid": true }],
  ["invalid, on", { "aria-invalid": true, defaultChecked: true }],
]

// The middle of the thumb when off and when on, in px from the corner.
const LEFT = [16, 16] as const
const RIGHT = [36, 16] as const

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
    forcedColors: "none",
    reducedMotion: "no-preference",
  })
  await inTheme("light")
})

describe.each(SURFACES)("Switch on %s", (surface) => {
  test.each(SHOWN)(
    "%s: the label reads at 4.5:1 and axe passes, at rest and focused",
    async (_, props) => {
      const { el } = row(surface, props)
      if (surface === "glass") await wallpaperReady()
      expect(await failuresInStates(el, el, states())).toEqual([])
    }
  )

  test.each(SHOWN)(
    "%s: the track's edge and the thumb measure 3:1, by day and at night",
    async (_, props) => {
      const { el, control } = row(surface, props)
      if (surface === "glass") await wallpaperReady()
      const [thumb, track] = control.checked
        ? ([RIGHT, LEFT] as const)
        : ([LEFT, RIGHT] as const)
      const low: string[] = []
      for (const theme of ["light", "dark"] as const) {
        await inTheme(theme)
        const measured = {
          edge: await edgeContrast(control, el),
          thumb: await pointContrast(control, thumb, track),
        }
        for (const [part, ratio] of Object.entries(measured))
          if (ratio < 3) low.push(`${theme} ${part}: ${ratio.toFixed(2)}`)
      }
      expect(low).toEqual([])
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

  test("round, 52 × 32", () => {
    const { control } = row()
    const box = control.getBoundingClientRect()
    expect({
      size: [box.width, box.height],
      round: parseFloat(getComputedStyle(control).borderTopLeftRadius) >= 16,
    }).toEqual({ size: [52, 32], round: true })
  })

  test.each(["no-preference", "more"] as const)(
    "contrast %s: a tap 22px above or below the middle lands on the switch",
    async (contrast) => {
      await commands.emulateMedia({ contrast })
      const { control } = row()
      const box = control.getBoundingClientRect()
      const x = box.left + box.width / 2
      const middle = box.top + box.height / 2
      const hits = [-21.5, 21.5].map(
        (dy) => document.elementFromPoint(x, middle + dy) === control
      )
      const area = parseFloat(getComputedStyle(control, "::after").height)
      expect({ hits, area: area >= 44 }).toEqual({
        hits: [true, true],
        area: true,
      })
    }
  )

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

  test.each([false, true])(
    "invalid, on=%s: a red edge and ring at rest, the solid band when focused",
    async (on) => {
      const { control } = row("glass", {
        "aria-invalid": true,
        defaultChecked: on,
      })
      const rest = getComputedStyle(control)
      const atRest = [
        rest.borderTopColor,
        rest.boxShadow.includes("0px 0px 0px 3px"),
      ]
      await userEvent.tab()
      const focused = getComputedStyle(control).boxShadow
      // --destructive by day is #98201a.
      expect({
        atRest,
        band: focused.includes("rgb(255, 255, 255) 0px 0px 0px 2px"),
        ring: focused.includes("0px 0px 0px 3px"),
      }).toEqual({
        atRest: ["rgb(152, 32, 26)", true],
        band: true,
        ring: false,
      })
    }
  )

  test.each([false, true])(
    "more contrast, invalid, on=%s: the 2px edge stays red",
    async (on) => {
      await commands.emulateMedia({ contrast: "more" })
      const { control } = row("glass", {
        "aria-invalid": true,
        defaultChecked: on,
      })
      const edges: string[] = []
      for (const theme of ["light", "dark"] as const) {
        await inTheme(theme)
        const style = getComputedStyle(control)
        edges.push(`${style.borderTopWidth} ${style.borderTopColor}`)
      }
      // --destructive: #98201a by day, #ffb4ab at night.
      expect(edges).toEqual(["2px rgb(152, 32, 26)", "2px rgb(255, 180, 171)"])
    }
  )

  test.each(["no-preference", "more"] as const)(
    "contrast %s: the thumb sits as far from either end",
    async (contrast) => {
      await commands.emulateMedia({ contrast })
      const gaps = [false, true].map((on) => {
        const { control } = row("glass", { defaultChecked: on })
        const thumb = getComputedStyle(control, "::before")
        const left = parseFloat(thumb.left) + (parseFloat(thumb.translate) || 0)
        return on ? control.clientWidth - left - parseFloat(thumb.width) : left
      })
      expect(gaps[0]).toBe(gaps[1])
    }
  )

  test.each([false, true])(
    "forced colours, on=%s: the thumb still shows which side is chosen",
    async (on) => {
      await commands.emulateMedia({ forcedColors: "active" })
      const { control } = row("bg-background", { defaultChecked: on })
      const ratio = await pointContrast(control, LEFT, RIGHT)
      expect(ratio).toBeGreaterThanOrEqual(3)
    }
  )
})
