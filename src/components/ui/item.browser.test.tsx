import { CaretRightIcon, GearSixIcon } from "@phosphor-icons/react"
import { afterEach, describe, expect, test } from "vite-plus/test"
import { userEvent } from "vite-plus/test/browser"
import { states } from "#test/browser/controls.tsx"
import {
  failuresInStates,
  inTheme,
  lineCount,
  render,
  slot,
  tokenColour,
  wallpaperReady,
} from "#test/browser/harness.ts"
import { Button } from "./button"
import { Card, CardContent } from "./card"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
} from "./item"

// DN-13 T7: rows (screens.md, More: icon, name, a short value, chevron; one
// glass panel per group). tokens.md: 16px padding top and bottom inside a
// grouped card, the row's lead line in body-strong, its summary in meta,
// 24px icons, --accent when hovered, focus as on every control. The
// plan: a short button label in the action slot stays on one line beside
// long text at 320px (the slot takes shrink-0).
function More() {
  return (
    <div className="w-80 p-4">
      <ItemGroup className="glass rounded-xl">
        <Item
          render={({ children, ...props }) => (
            <a href="#settings" {...props}>
              {children}
            </a>
          )}
        >
          <ItemMedia variant="icon">
            <GearSixIcon />
          </ItemMedia>
          <ItemContent>
            <ItemTitle>Settings</ItemTitle>
            <ItemDescription>Identity, offers and sending</ItemDescription>
          </ItemContent>
          <ItemActions>
            <CaretRightIcon className="size-4" />
          </ItemActions>
        </Item>
        <ItemSeparator />
        <Item>
          <ItemContent>
            <ItemTitle>Example Studio Ltd</ItemTitle>
            <ItemDescription>
              Their booking page takes 6 seconds on a phone, and the contact
              form drops the message on a slow connection.
            </ItemDescription>
          </ItemContent>
          <ItemActions>
            <Button size="sm">Send draft</Button>
          </ItemActions>
        </Item>
      </ItemGroup>
    </div>
  )
}

afterEach(async () => {
  await inTheme("light")
})

describe("Item", () => {
  test("rows split by a hairline touch it: 16px padding, the line, 16px", () => {
    const rows = [
      ...render(<More />).querySelectorAll<HTMLElement>("[data-slot=item]"),
    ].map((row) => row.getBoundingClientRect())
    const line = document
      .querySelector("[data-slot=item-separator]")
      ?.getBoundingClientRect()
    expect({
      above: Math.round((line?.top ?? 0) - (rows[0]?.bottom ?? 0)),
      line: line?.height,
      below: Math.round((rows[1]?.top ?? 0) - (line?.bottom ?? 0)),
    }).toEqual({ above: 0, line: 1, below: 0 })
  })
  test("16px from its top and bottom, 24px icons, the tokens' type", () => {
    const el = render(<More />)
    const row = slot(el, "item")
    const style = getComputedStyle(row)
    expect([style.paddingTop, style.paddingBottom]).toEqual(["16px", "16px"])
    const icon = slot(el, "item-media").querySelector("svg")
    expect(icon?.getBoundingClientRect().width).toBe(24)
    const title = getComputedStyle(slot(el, "item-title"))
    expect([title.fontSize, title.fontWeight]).toEqual(["16px", "500"])
    expect(getComputedStyle(slot(el, "item-description")).fontSize).toBe("13px")
  })

  test("a short button beside long text stays on one line at 320px", () => {
    const el = render(<More />)
    const button = el.querySelector("button")
    if (!button) throw new Error("no button")
    expect(lineCount(button)).toBe(1)
    const text = el.querySelectorAll('[data-slot="item-content"]')[1]
    expect(button.getBoundingClientRect().left).toBeGreaterThanOrEqual(
      text?.getBoundingClientRect().right ?? Infinity
    )
  })

  // WCAG 1.4.10 and 1.4.12: a row has nowhere else to show the rest.
  test("long names and descriptions show whole at 320px", () => {
    const el = render(
      <Item className="w-80">
        <ItemContent>
          <ItemTitle>{"Example Studio Ltd, ".repeat(5)}</ItemTitle>
          <ItemDescription>
            {"The contact form drops the message. ".repeat(6)}
          </ItemDescription>
        </ItemContent>
      </Item>
    )
    const cut = ["item-title", "item-description"].filter((name) => {
      const { scrollHeight, clientHeight, scrollWidth, clientWidth } = slot(
        el,
        name
      )
      return scrollHeight > clientHeight || scrollWidth > clientWidth
    })
    expect(cut).toEqual([])
  })

  test("its actions slot never shrinks (tokens.md, Space)", () => {
    expect(
      getComputedStyle(slot(render(<More />), "item-actions")).flexShrink
    ).toBe("0")
  })

  test("its text holds 4.5:1 at rest, focused and hovered, and axe passes", async () => {
    await wallpaperReady()
    const el = render(<More />)
    const row = slot(el, "item")
    const hovered = {
      name: "hover",
      enter: () => userEvent.hover(row),
      leave: () => userEvent.unhover(row),
    }
    expect(await failuresInStates(el, row, [...states(), hovered])).toEqual([])
  })

  test("flush rows reach the card's edges and draw focus inside them", async () => {
    // The card clips what overflows it (its rounded corners), so a ring
    // drawn outside a row at the card's edge would lose its sides.
    const card = slot(
      render(
        <div className="w-80">
          <Card>
            <CardContent>
              <ItemGroup flush>
                <Item
                  render={({ children, ...props }) => (
                    <a href="#settings" {...props}>
                      {children}
                    </a>
                  )}
                >
                  <ItemContent>
                    <ItemTitle>Settings</ItemTitle>
                  </ItemContent>
                </Item>
              </ItemGroup>
            </CardContent>
          </Card>
        </div>
      ),
      "card"
    )
    const row = slot(card, "item")
    await userEvent.tab()
    expect(document.activeElement).toBe(row)
    const style = getComputedStyle(row)
    const reach =
      parseFloat(style.outlineOffset) + parseFloat(style.outlineWidth)
    const edges = card.getBoundingClientRect()
    const box = row.getBoundingClientRect()
    expect({
      left: box.left - edges.left,
      right: edges.right - box.right,
      outlineOutside: reach > 0,
      bandInside: style.boxShadow.includes("inset"),
      radius: style.borderRadius,
    }).toEqual({
      left: 0,
      right: 0,
      outlineOutside: false,
      bandInside: true,
      radius: "0px",
    })
  })

  test("focus: a 2px outline in --ring over a 2px --ring-offset band", async () => {
    const row = slot(render(<More />), "item")
    await userEvent.tab()
    expect(document.activeElement).toBe(row)
    const style = getComputedStyle(row)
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

  test("a hovered link row takes --accent", async () => {
    const el = render(<More />)
    const row = slot(el, "item")
    await userEvent.hover(row)
    await Promise.all(row.getAnimations().map((a) => a.finished))
    expect(getComputedStyle(row).backgroundColor).toBe(
      tokenColour("bg-accent", "backgroundColor")
    )
  })
})
