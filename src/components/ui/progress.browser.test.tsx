import { afterEach, describe, expect, test } from "vite-plus/test"
import { commands, page } from "vite-plus/test/browser"
import {
  axeBoth,
  inTheme,
  pointContrast,
  render,
  slot,
  wallpaperReady,
  worstContrast,
} from "#test/browser/harness.ts"
import { Button } from "./button"
import { Progress } from "./progress"
import { Spinner } from "./spinner"

// DN-13 T7. Progress: the cost cap ("$23.40 of $60"), a --brand fill
// (tokens.md: every state fill) on a --muted track, the fill 3:1 against
// the track (WCAG 1.4.11: it is the information). Spinner: shadcn's, but
// under reduced motion it fades instead of turning (tokens.md, Motion).
function CostCap() {
  return (
    <div className="p-4">
      <div className="glass flex flex-col gap-2 rounded-xl p-4">
        <div className="flex justify-between text-meta">
          <span id="spend-label">Spend this month</span>
          <span aria-hidden="true">$23.40 of $60</span>
        </div>
        <Progress
          aria-labelledby="spend-label"
          value={23.4}
          max={60}
          aria-valuetext="$23.40 of $60"
        />
        <p className="flex items-center gap-2 text-meta">
          <Spinner /> Checking the bill
        </p>
      </div>
    </div>
  )
}

afterEach(async () => {
  await commands.emulateMedia({
    reducedMotion: "no-preference",
    forcedColors: null,
  })
  await inTheme("light")
})

describe("Progress", () => {
  test("is named by its label and read as the amount, not a percentage", () => {
    render(<CostCap />)
    const bar = page.getByRole("progressbar", { name: "Spend this month" })
    expect(bar.element().getAttribute("aria-valuetext")).toBe("$23.40 of $60")
  })

  test("axe passes in both themes", async () => {
    expect(await axeBoth(render(<CostCap />))).toEqual({ light: [], dark: [] })
  })

  test.each(["light", "dark"] as const)(
    "%s: the fill holds 3:1 against its track on glass",
    async (theme) => {
      await inTheme(theme)
      await wallpaperReady()
      const bar = slot(render(<CostCap />), "progress")
      const { width, height } = bar.getBoundingClientRect()
      const ratio = await pointContrast(
        bar,
        [width * 0.1, height / 2],
        [width * 0.9, height / 2]
      )
      expect(ratio).toBeGreaterThanOrEqual(3)
    }
  )

  test("under forced colours the browser draws it, in system colours", async () => {
    await commands.emulateMedia({ forcedColors: "active" })
    const bar = slot(render(<CostCap />), "progress")
    expect(getComputedStyle(bar).appearance).toBe("auto")
  })
})

describe("Spinner", () => {
  test("turns once a second", () => {
    const spinner = slot(render(<CostCap />), "spinner").querySelector(
      "svg"
    ) as SVGElement
    const style = getComputedStyle(spinner)
    expect([style.animationName, style.animationDuration]).toEqual([
      "spin",
      "1s",
    ])
  })

  test("under reduced motion it fades instead of turning", async () => {
    await commands.emulateMedia({ reducedMotion: "reduce" })
    const spinner = slot(render(<CostCap />), "spinner").querySelector(
      "svg"
    ) as SVGElement
    expect(getComputedStyle(spinner).animationName).toBe("pulse")
  })

  test.each(["light", "dark"] as const)(
    "%s: it holds 3:1 on glass (WCAG 1.4.11: it is the only sign of work)",
    async (theme) => {
      await inTheme(theme)
      await wallpaperReady()
      const spinner = slot(render(<CostCap />), "spinner")
      // Stopped at its first frame, so the pixels under it hold still.
      for (const animation of spinner.getAnimations({ subtree: true })) {
        animation.currentTime = 0
        animation.pause()
      }
      expect(await worstContrast(spinner)).toBeGreaterThanOrEqual(3)
    }
  )

  test("in a button with a label it is 20px, as the button's icons", () => {
    const el = render(
      <div>
        <Button disabled>
          <Spinner data-icon="inline-start" />
          Sending
        </Button>
      </div>
    )
    const icon = slot(el, "spinner").querySelector("svg")
    expect(icon?.getBoundingClientRect().width).toBe(20)
  })
})
