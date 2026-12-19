import { CaretRightIcon, GearSixIcon } from "@phosphor-icons/react"
import { afterEach, describe, expect, test } from "vite-plus/test"
import { userEvent } from "vite-plus/test/browser"
import { states } from "#test/browser/controls.tsx"
import {
  failuresInStates,
  inTheme,
  render,
  slot,
  wallpaperReady,
} from "#test/browser/harness.ts"
import { Button } from "./button"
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

/** How many lines of text an element's own text takes. */
function lines(el: Element) {
  const range = document.createRange()
  range.selectNodeContents(el)
  return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size
}

describe("Item", () => {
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
    expect(lines(button)).toBe(1)
    const text = el.querySelectorAll('[data-slot="item-content"]')[1]
    expect(button.getBoundingClientRect().left).toBeGreaterThanOrEqual(
      text?.getBoundingClientRect().right ?? Infinity
    )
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
    const probe = document.createElement("div")
    probe.className = "bg-accent"
    document.body.appendChild(probe)
    expect(getComputedStyle(row).backgroundColor).toBe(
      getComputedStyle(probe).backgroundColor
    )
    probe.remove()
  })
})
