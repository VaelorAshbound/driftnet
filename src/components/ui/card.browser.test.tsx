import { afterEach, describe, expect, test } from "vite-plus/test"
import {
  axeBoth,
  inTheme,
  render,
  slot,
  wallpaperReady,
  worstContrast,
} from "#test/browser/harness.ts"
import { Badge } from "./badge"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "./card"

// DN-13 T5: the Card is glass over the wallpaper (tokens.md, Glass and
// Space): radius xl, 16px padding, heading, body and meta type. Done when
// its text holds 4.5:1 over the real wallpaper, by day and at night, as
// glass and as solid glass.
function lead() {
  return render(
    <div className="p-4">
      <Card>
        <CardHeader>
          <CardTitle>Example Studio Ltd</CardTitle>
          <CardDescription>Larkhaven · audited 2 days ago</CardDescription>
          <CardAction>
            <Badge>New</Badge>
          </CardAction>
        </CardHeader>
        <CardContent>
          Their booking page takes 6 seconds on a phone. Jordan Sample replied
          to the first note.
        </CardContent>
        <CardFooter>Score 82</CardFooter>
      </Card>
    </div>
  )
}

afterEach(async () => {
  delete document.documentElement.dataset.surfaces
  await inTheme("light")
})

describe("Card", () => {
  test("is glass, rounded xl, with 16px padding", () => {
    const card = slot(lead(), "card")
    const style = getComputedStyle(card)
    expect(style.backdropFilter).toBe("blur(44px) saturate(1.7)")
    expect(style.borderRadius).toBe("22.4px")
    expect(style.paddingTop).toBe("16px")
    expect(getComputedStyle(slot(card, "card-content")).paddingLeft).toBe(
      "16px"
    )
  })

  test("uses the type scale: heading, meta, body", () => {
    const card = slot(lead(), "card")
    const title = getComputedStyle(slot(card, "card-title"))
    expect([title.fontSize, title.fontWeight]).toEqual(["17px", "650"])
    expect(getComputedStyle(slot(card, "card-description")).fontSize).toBe(
      "13px"
    )
    const body = getComputedStyle(slot(card, "card-content"))
    expect([body.fontSize, body.lineHeight]).toEqual(["16px", "24px"])
  })

  test("the footer is a part inside glass, not glass itself", () => {
    const footer = getComputedStyle(slot(slot(lead(), "card"), "card-footer"))
    expect(footer.backdropFilter).toBe("none")
  })

  test.each([
    { theme: "light", surfaces: "glass" },
    { theme: "dark", surfaces: "glass" },
    { theme: "light", surfaces: "solid" },
    { theme: "dark", surfaces: "solid" },
  ] as const)(
    "$theme, $surfaces: text reads at 4.5:1 over the wallpaper",
    async ({ theme, surfaces }) => {
      if (surfaces === "solid")
        document.documentElement.dataset.surfaces = "solid"
      const card = slot(lead(), "card")
      await inTheme(theme)
      await wallpaperReady()
      expect(await worstContrast(card)).toBeGreaterThanOrEqual(4.5)
    }
  )

  test("passes axe in both themes", async () => {
    const found = await axeBoth(lead())
    expect(found).toEqual({ light: [], dark: [] })
  })
})
