import { afterEach, describe, expect, test } from "vite-plus/test"
import { commands, userEvent } from "vite-plus/test/browser"
import { onSurface, SURFACES, states } from "#test/browser/controls.tsx"
import {
  drawnContrast,
  edgeContrast,
  failuresInStates,
  finished,
  inTheme,
  pointContrast,
  render,
  wallpaperReady,
} from "#test/browser/harness.ts"
import { SegmentedControl, SegmentedControlItem } from "./segmented-control"

// DN-13 T9: one choice of a few, side by side (checkpoint 2: the theme as
// Auto · Day · Night; a select's open list is the browser's own). Native
// radios in a fieldset: named by the legend, arrow keys move the choice,
// no script needed. tokens.md: round, the chosen segment --brand (States),
// an --input edge (3:1) on the --field track, 44px to tap, the label type,
// press 0.97, focus as the outline.
const NAMES = ["Auto", "Day", "Night"] as const

function theme(surface: (typeof SURFACES)[number] = "glass") {
  const el = render(
    onSurface(
      surface,
      <fieldset>
        <legend className="mb-2 text-body-strong text-foreground">Theme</legend>
        <SegmentedControl>
          {NAMES.map((name, i) => (
            <SegmentedControlItem
              key={name}
              name="theme"
              value={name}
              defaultChecked={i === 0}
            >
              {name}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
      </fieldset>
    )
  )
  const track = el.querySelector<HTMLElement>('[data-slot="segmented-control"]')
  const items = [
    ...el.querySelectorAll<HTMLElement>('[data-slot="segmented-control-item"]'),
  ]
  const radios = [...el.querySelectorAll<HTMLInputElement>("input")]
  if (!track || items.length !== 3) throw new Error("no control drawn")
  return { el, track, items, radios }
}

/** The chosen (first) segment against the second, as drawn. */
function chosenAgainstTheRest(track: HTMLElement, items: HTMLElement[]) {
  const origin = track.getBoundingClientRect()
  // Inside each segment, clear of its text: 6px in from its left side.
  const at = (item: HTMLElement | undefined) => {
    const box = item?.getBoundingClientRect()
    return [
      (box?.left ?? 0) - origin.left + 6,
      (box?.height ?? 0) / 2 + 4,
    ] as const
  }
  return pointContrast(track, at(items[0]), at(items[1]))
}

const chosen = (radios: HTMLInputElement[]) =>
  radios.find((radio) => radio.checked)?.value

afterEach(async () => {
  await commands.release()
  await commands.emulateMedia({
    forcedColors: "none",
    colorScheme: null,
    reducedMotion: "no-preference",
  })
  await inTheme("light")
})

describe.each(SURFACES)("SegmentedControl on %s", (surface) => {
  test("the labels read at 4.5:1 and axe passes, at rest and focused", async () => {
    const { el, track } = theme(surface)
    if (surface === "glass") await wallpaperReady()
    expect(await failuresInStates(el, track, states())).toEqual([])
  })

  test("the track's edge measures 3:1, and the chosen segment 3:1 against the rest", async () => {
    const { el, track, items } = theme(surface)
    if (surface === "glass") await wallpaperReady()
    const low: string[] = []
    for (const name of ["light", "dark"] as const) {
      await inTheme(name)
      const measured = {
        edge: await edgeContrast(track, el),
        chosen: await chosenAgainstTheRest(track, items),
      }
      for (const [part, ratio] of Object.entries(measured))
        if (ratio < 3) low.push(`${name} ${part}: ${ratio.toFixed(2)}`)
    }
    expect(low).toEqual([])
  })
})

describe("SegmentedControl's behaviour and look (tokens.md)", () => {
  test("radios named by their labels, in a group named by the legend", () => {
    const { el, radios } = theme()
    expect({
      group: el.querySelector("fieldset legend")?.textContent,
      names: radios.map((radio) => radio.labels?.[0]?.textContent),
      types: radios.map((radio) => radio.type),
      chosen: chosen(radios),
    }).toEqual({
      group: "Theme",
      names: [...NAMES],
      types: ["radio", "radio", "radio"],
      chosen: "Auto",
    })
  })

  test("arrow keys move the choice; a tap chooses too", async () => {
    const { items, radios } = theme()
    await userEvent.tab()
    await userEvent.keyboard("{ArrowRight}")
    const afterArrow = chosen(radios)
    await userEvent.click(items[2] ?? document.body)
    expect([afterArrow, chosen(radios)]).toEqual(["Day", "Night"])
  })

  test("the chosen segment is --brand, its label --brand-foreground", async () => {
    const { items } = theme()
    const seen: string[][] = []
    for (const name of ["light", "dark"] as const) {
      await inTheme(name)
      const style = items[0] && getComputedStyle(items[0])
      seen.push([style?.backgroundColor ?? "", style?.color ?? ""])
    }
    // --brand #64459c / #cdbfff, --brand-foreground #fff / #111216.
    expect(seen).toEqual([
      ["rgb(100, 69, 156)", "rgb(255, 255, 255)"],
      ["rgb(205, 191, 255)", "rgb(17, 18, 22)"],
    ])
  })

  test("round; three segments in one row, each 44px tall, at 320px", () => {
    const { el, track, items } = theme()
    el.style.width = "320px"
    const boxes = items.map((item) => item.getBoundingClientRect())
    expect({
      round: parseFloat(getComputedStyle(track).borderTopLeftRadius) >= 22,
      oneRow: new Set(boxes.map((box) => Math.round(box.top))).size,
      tall: boxes.every((box) => box.height >= 44),
      inside: track.getBoundingClientRect().right <= 320,
    }).toEqual({ round: true, oneRow: 1, tall: true, inside: true })
  })

  test("focus: a 2px outline in --ring over a 2px --ring-offset band", async () => {
    const { items } = theme()
    await userEvent.tab()
    const style = items[0] && getComputedStyle(items[0])
    expect({
      outline: [style?.outlineStyle, style?.outlineWidth, style?.outlineOffset],
      color: style?.outlineColor,
      band: style?.boxShadow.includes("rgb(255, 255, 255) 0px 0px 0px 2px"),
    }).toEqual({
      outline: ["solid", "2px", "2px"],
      color: "rgb(100, 69, 156)",
      band: true,
    })
  })

  test("pressed: scales to 0.97; under reduced motion nothing moves", async () => {
    const { items } = theme()
    const second = '[data-slot="segmented-control-item"]:nth-child(2)'
    const scale = async () => {
      await commands.pressDown(second)
      if (items[1]) await finished(items[1])
      const seen = items[1] && getComputedStyle(items[1]).scale
      await commands.release()
      return seen
    }
    const pressed = await scale()
    await commands.emulateMedia({ reducedMotion: "reduce" })
    const still = await scale()
    expect([pressed, still]).toEqual(["0.97", "none"])
  })

  test("a disabled segment doesn't move when pressed", async () => {
    const el = render(
      <SegmentedControl>
        <SegmentedControlItem name="send" value="now" defaultChecked>
          Now
        </SegmentedControlItem>
        <SegmentedControlItem name="send" value="later" disabled>
          Later
        </SegmentedControlItem>
      </SegmentedControl>
    )
    const off = el.querySelectorAll<HTMLElement>(
      '[data-slot="segmented-control-item"]'
    )[1]
    await commands.pressDown(
      '[data-slot="segmented-control-item"]:nth-child(2)'
    )
    if (off) await finished(off)
    const seen = off && getComputedStyle(off).scale
    await commands.release()
    expect(seen).toBe("none")
  })

  test("a label that wraps at 320px: every segment grows to fit it, alike", () => {
    const el = render(
      <div className="w-80">
        <SegmentedControl>
          {["Every morning", "Only on weekdays", "Never"].map((name, i) => (
            <SegmentedControlItem
              key={name}
              name="digest"
              value={name}
              defaultChecked={i === 0}
            >
              {name}
            </SegmentedControlItem>
          ))}
        </SegmentedControl>
      </div>
    )
    const items = [
      ...el.querySelectorAll<HTMLElement>(
        '[data-slot="segmented-control-item"]'
      ),
    ]
    const heights = items.map((item) => item.getBoundingClientRect().height)
    expect({
      grew: heights.every((height) => height > 44),
      alike: new Set(heights).size,
      fits: items.every((item) => item.scrollHeight <= item.clientHeight),
    }).toEqual({ grew: true, alike: 1, fits: true })
  })

  test("under forced colours the chosen segment still stands out, 3:1", async () => {
    await commands.emulateMedia({ forcedColors: "active" })
    const { track, items } = theme("bg-background")
    expect(await chosenAgainstTheRest(track, items)).toBeGreaterThanOrEqual(3)
  })

  test.each(["light", "dark"] as const)(
    "under forced colours every label reads at 4.5:1, the chosen one too (%s)",
    async (scheme) => {
      await commands.emulateMedia({
        forcedColors: "active",
        colorScheme: scheme,
      })
      await inTheme(scheme)
      const { items } = theme("bg-background")
      const low: string[] = []
      for (const item of items) {
        const words = item.querySelector("span")
        if (!words) throw new Error("no label drawn")
        const measured = await drawnContrast(words)
        if (measured < 4.5) low.push(`${words.textContent}: ${measured}`)
      }
      expect(low).toEqual([])
    }
  )
})
