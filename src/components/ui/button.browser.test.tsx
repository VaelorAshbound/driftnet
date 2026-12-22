import { PaperPlaneTiltIcon } from "@phosphor-icons/react"
import { afterEach, describe, expect, test } from "vite-plus/test"
import { commands, userEvent } from "vite-plus/test/browser"
import {
  axeBoth,
  failuresInStates,
  inTheme,
  render,
  slot,
  type State,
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
const SELECTOR = "[data-slot=button]"

function states(button: HTMLElement): State[] {
  return [
    // The mouse stays where the last test left it, often over this $button.
    { name: "rest", enter: () => userEvent.unhover(button) },
    {
      name: "hover",
      enter: () => userEvent.hover(button),
      leave: () => userEvent.unhover(button),
    },
    { name: "focus", enter: () => userEvent.tab(), leave: () => button.blur() },
    {
      name: "pressed",
      enter: () => commands.pressDown(SELECTOR),
      leave: () => commands.release(),
    },
  ]
}

const the = (el: HTMLElement) => slot(el, "button")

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
      const failures = await failuresInStates(el, button, states(button))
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

  test.each(["default", "secondary", "ghost", "destructive"] as const)(
    "more contrast: the %s variant's edge is 2px foreground too",
    async (variant) => {
      await commands.emulateMedia({ contrast: "more" })
      const button = the(render(<Button variant={variant}>Edit</Button>))
      const style = getComputedStyle(button)
      expect([style.borderTopWidth, style.borderTopColor]).toEqual([
        "2px",
        "rgb(17, 18, 22)",
      ])
    }
  )

  test("more contrast: a link button is underlined, not boxed", async () => {
    await commands.emulateMedia({ contrast: "more" })
    const button = the(render(<Button variant="link">See the audit</Button>))
    const style = getComputedStyle(button)
    expect([style.textDecorationLine, style.borderTopColor]).toEqual([
      "underline",
      "rgba(0, 0, 0, 0)",
    ])
  })

  test.each(["default", "sm"] as const)(
    "%s: a label too long for the screen wraps inside the button",
    (size) => {
      const el = render(
        <div className="flex w-40">
          <Button size={size}>Send the follow-up to Larkhaven Dental</Button>
        </div>
      )
      const button = the(el)
      const row = el.getBoundingClientRect()
      const box = button.getBoundingClientRect()
      const label = document.createRange()
      label.selectNodeContents(button)
      const text = label.getBoundingClientRect()
      expect(box.right).toBeLessThanOrEqual(row.right)
      expect([text.left >= box.left, text.right <= box.right]).toEqual([
        true,
        true,
      ])
      expect([text.top - box.top > 4, box.bottom - text.bottom > 4]).toEqual([
        true,
        true,
      ])
      expect(label.getClientRects().length).toBeGreaterThan(1)
    }
  )

  test("invalid and focused: the band stays solid, by day and at night", async () => {
    // Review of PR #46: nova's invalid ring came later in the CSS and
    // turned the band into a 20% red haze around the focus outline.
    const button = the(
      render(
        <div>
          <Button aria-invalid>Send draft</Button>
        </div>
      )
    )
    await userEvent.tab()
    const seen: Record<string, string> = {}
    for (const theme of ["light", "dark"] as const) {
      await inTheme(theme)
      const shadow = getComputedStyle(button).boxShadow
      seen[theme] = shadow.includes("0px 0px 0px 3px") ? "red ring" : shadow
    }
    // --ring-offset: #fff by day, #111216 at night.
    expect(seen.light).toContain("rgb(255, 255, 255) 0px 0px 0px 2px")
    expect(seen.dark).toContain("rgb(17, 18, 22) 0px 0px 0px 2px")
  })

  test("invalid: the edge is full --destructive, by day and at night", async () => {
    const button = the(
      render(
        <div>
          <Button aria-invalid>Send draft</Button>
        </div>
      )
    )
    const edges: string[] = []
    for (const theme of ["light", "dark"] as const) {
      await inTheme(theme)
      edges.push(getComputedStyle(button).borderTopColor)
    }
    expect(edges).toEqual(["rgb(152, 32, 26)", "rgb(255, 180, 171)"])
  })

  test("invalid at rest: the red ring stays, by day and at night", async () => {
    // Review of PR #47: a width-only check passed with the colour removed.
    const button = the(
      render(
        <div>
          <Button aria-invalid>Send draft</Button>
        </div>
      )
    )
    const rings: string[] = []
    for (const theme of ["light", "dark"] as const) {
      await inTheme(theme)
      rings.push(getComputedStyle(button).boxShadow)
    }
    // --destructive at 20% by day and 40% at night, 3px wide.
    expect(rings).toEqual([
      expect.stringContaining(
        "oklab(0.445639 0.138021 0.0744938 / 0.2) 0px 0px 0px 3px"
      ),
      expect.stringContaining(
        "oklab(0.838303 0.0795822 0.0401248 / 0.4) 0px 0px 0px 3px"
      ),
    ])
  })

  test("press on --ease-out, colour changes on plain ease (Motion)", () => {
    const button = the(
      render(
        <div>
          <Button>Send draft</Button>
        </div>
      )
    )
    const style = getComputedStyle(button)
    expect([style.transitionProperty, style.transitionTimingFunction]).toEqual([
      "scale, color, background-color",
      "cubic-bezier(0.23, 1, 0.32, 1), ease, ease",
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

  test("loading (focusable while disabled): dimmed, but whole while it holds focus", async () => {
    // Half opacity would halve the outline and band it keeps focus for.
    const button = the(
      render(
        <div className="p-4">
          <Button disabled focusableWhenDisabled>
            Load again
          </Button>
        </div>
      )
    )
    const rest = getComputedStyle(button).opacity
    await userEvent.tab()
    const style = getComputedStyle(button)
    expect({
      rest,
      focused: document.activeElement === button,
      announced: button.getAttribute("aria-disabled"),
      look: [style.opacity, style.pointerEvents],
    }).toEqual({
      rest: "0.5",
      focused: true,
      announced: "true",
      look: ["1", "none"],
    })
  })

  test("disabled by its fieldset: half opacity, no pointer", () => {
    // The browser disables it; Base UI's disabled prop stays false.
    const el = render(
      <fieldset disabled className="p-4">
        <Button>Send draft</Button>
      </fieldset>
    )
    const style = getComputedStyle(the(el))
    expect([style.opacity, style.pointerEvents]).toEqual(["0.5", "none"])
  })
})
