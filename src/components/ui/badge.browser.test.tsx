import { CalendarDotsIcon } from "@phosphor-icons/react"
import { afterEach, describe, expect, test } from "vite-plus/test"
import { commands, userEvent } from "vite-plus/test/browser"
import {
  failuresInStates,
  inTheme,
  render,
  slot,
  type State,
} from "#test/browser/harness.ts"
import { Badge } from "./badge"

// DN-13 T4: every variant on the surfaces tokens.md measured badges on (a
// card over the page, and solid glass), by day and at night. Badge text is
// 11px: 4.5:1. As a link it also hovers and takes focus.
const VARIANTS = [
  "default",
  "secondary",
  "outline",
  "ghost",
  "destructive",
  "link",
] as const
const SELECTOR = "[data-slot=badge]"
const SURFACES = {
  card: (badge: React.ReactNode) => (
    <div className="bg-background p-4">
      <div className="bg-card p-4">{badge}</div>
    </div>
  ),
  "glass-solid": (badge: React.ReactNode) => (
    <div className="bg-glass-solid p-4">{badge}</div>
  ),
}

const the = (el: HTMLElement) => slot(el, "badge")

function states(badge: HTMLElement): State[] {
  return [
    // The mouse stays where the last test left it, often over this $badge.
    { name: "rest", enter: () => userEvent.unhover(badge) },
    {
      name: "hover",
      enter: () => userEvent.hover(badge),
      leave: () => userEvent.unhover(badge),
    },
    { name: "focus", enter: () => userEvent.tab(), leave: () => badge.blur() },
  ]
}

afterEach(async () => {
  await commands.emulateMedia({ forcedColors: "none" })
  await inTheme("light")
})

describe.each(Object.entries(SURFACES))("Badge on %s", (_, surface) => {
  test.each(VARIANTS)(
    "%s link reads at 4.5:1 and passes axe at rest, hover and focus",
    async (variant) => {
      const el = render(
        surface(
          <Badge
            variant={variant}
            render={({ children, ...props }) => (
              <a href="#leads" {...props}>
                {children}
              </a>
            )}
          >
            <CalendarDotsIcon data-icon="inline-start" />
            Due today
          </Badge>
        )
      )
      const badge = the(el)
      const failures = await failuresInStates(el, badge, states(badge))
      expect(failures).toEqual([])
    }
  )
})

describe("Badge's shape and states (tokens.md)", () => {
  test("round, 22px tall, the badge type, a 16px icon", () => {
    const badge = the(
      render(
        <div>
          <Badge>
            <CalendarDotsIcon data-icon="inline-start" />
            Coming
          </Badge>
        </div>
      )
    )
    const style = getComputedStyle(badge)
    const icon = badge.querySelector("svg")?.getBoundingClientRect()
    expect({
      height: badge.getBoundingClientRect().height,
      round: parseFloat(style.borderTopLeftRadius) >= 11,
      size: style.fontSize,
      weight: style.fontWeight,
      tracking: style.letterSpacing,
      icon: icon && [icon.width, icon.height],
    }).toEqual({
      height: 22,
      round: true,
      size: "11px",
      weight: "650",
      tracking: "0.11px",
      icon: [16, 16],
    })
  })

  test("the soft badges are their colour at 16%, never --primary", () => {
    const el = render(
      <div className="flex gap-2">
        <Badge>Coming</Badge>
        <Badge variant="destructive">Urgent</Badge>
      </div>
    )
    const [brand, red] = [...el.querySelectorAll<HTMLElement>(SELECTOR)].map(
      (b) => getComputedStyle(b)
    )
    // --brand #64459c and --destructive #98201a by day.
    expect([brand?.color, red?.color]).toEqual([
      "rgb(100, 69, 156)",
      "rgb(152, 32, 26)",
    ])
    expect(brand?.backgroundColor).toMatch(/0\.16\)$/)
    expect(red?.backgroundColor).toMatch(/0\.16\)$/)
  })

  test("outline: an edge in --input, which holds 3:1", () => {
    const badge = the(
      render(
        <div>
          <Badge variant="outline">Draft</Badge>
        </div>
      )
    )
    // --input rgb(17 18 22 / 0.7) by day.
    expect(getComputedStyle(badge).borderTopColor).toBe("rgba(17, 18, 22, 0.7)")
  })

  test("a link badge's focus: 2px outline in --ring, offset 2px", async () => {
    const badge = the(
      render(
        <div>
          <Badge
            render={({ children, ...props }) => (
              <a href="#leads" {...props}>
                {children}
              </a>
            )}
          >
            Due
          </Badge>
        </div>
      )
    )
    await userEvent.tab()
    const style = getComputedStyle(badge)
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

  test("an invalid link badge's focus: the band stays solid", async () => {
    const badge = the(
      render(
        <div>
          <Badge
            aria-invalid
            render={({ children, ...props }) => (
              <a href="#leads" {...props}>
                {children}
              </a>
            )}
          >
            Due
          </Badge>
        </div>
      )
    )
    await userEvent.tab()
    expect(getComputedStyle(badge).boxShadow).toContain(
      "rgb(255, 255, 255) 0px 0px 0px 2px"
    )
  })

  test("a link badge's focus in forced colours: the outline is drawn", async () => {
    await commands.emulateMedia({ forcedColors: "active" })
    const badge = the(
      render(
        <div>
          <Badge
            render={({ children, ...props }) => (
              <a href="#leads" {...props}>
                {children}
              </a>
            )}
          >
            Due
          </Badge>
        </div>
      )
    )
    await userEvent.tab()
    const style = getComputedStyle(badge)
    expect([style.outlineStyle, style.outlineWidth]).toEqual(["solid", "2px"])
  })
})
