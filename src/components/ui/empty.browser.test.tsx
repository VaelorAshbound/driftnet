import { UsersThreeIcon } from "@phosphor-icons/react"
import { afterEach, describe, expect, test } from "vite-plus/test"
import {
  axeBoth,
  inTheme,
  render,
  slot,
  tokenColour,
  wallpaperReady,
  worstContrast,
} from "#test/browser/harness.ts"
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "./empty"

// DN-13 T7: an empty tab (screens.md: what will appear and when, one
// sentence, the tab's icon, no button). tokens.md: the title in the title
// role (28 / 1.1, 650), the icon in --brand on its own 16% tint (the tint
// rule) on a 12.8px tile (radius-md),
// the description in --muted-foreground. Contrast on a card: title 3:1
// (large text), description 4.5:1, icon 3:1.
function Leads() {
  return (
    <div className="p-4">
      <Empty className="glass">
        <EmptyHeader>
          <EmptyMedia variant="icon">
            <UsersThreeIcon />
          </EmptyMedia>
          <EmptyTitle>No leads yet</EmptyTitle>
          <EmptyDescription>
            Leads appear here after the first search, each morning at 06:00.
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    </div>
  )
}

afterEach(async () => {
  await inTheme("light")
})

describe("Empty", () => {
  test("the title role, a --brand icon on its 16% tint, a radius-md tile", () => {
    const el = render(<Leads />)
    const title = getComputedStyle(slot(el, "empty-title"))
    expect([title.fontSize, title.fontWeight]).toEqual(["28px", "650"])
    const tile = slot(el, "empty-icon")
    expect(getComputedStyle(tile).borderRadius).toBe("12.8px")
    expect(getComputedStyle(tile).backgroundColor).toBe(
      tokenColour("bg-brand/16", "backgroundColor")
    )
    expect(getComputedStyle(tile).color).toBe(
      tokenColour("text-brand", "color")
    )
    expect(tile.querySelector("svg")?.getBoundingClientRect().width).toBe(24)
  })

  test.each(["light", "dark"] as const)(
    "%s: description 4.5:1, title and icon 3:1, over the wallpaper",
    async (theme) => {
      await inTheme(theme)
      await wallpaperReady()
      const el = render(<Leads />)
      const ratios = {
        description: await worstContrast(slot(el, "empty-description")),
        title: await worstContrast(slot(el, "empty-title")),
        icon: await worstContrast(slot(el, "empty-icon")),
      }
      expect({
        description: ratios.description >= 4.5,
        title: ratios.title >= 3,
        icon: ratios.icon >= 3,
      }).toEqual({ description: true, title: true, icon: true })
    }
  )

  test("axe passes in both themes", async () => {
    expect(await axeBoth(render(<Leads />))).toEqual({ light: [], dark: [] })
  })
})
