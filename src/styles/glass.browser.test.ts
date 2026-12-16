// The glass utility (tokens.md, Glass; DN-13 T5): --glass, blurred and
// saturated, with sheen, edge and lift as one shadow; solid --glass-solid
// with the blur off when the browser has no backdrop-filter, the phone asks
// for more contrast or less transparency, or the "Solid surfaces" switch is
// on.
import { afterEach, describe, expect, test } from "vite-plus/test"
import { commands } from "vite-plus/test/browser"
import { inTheme, mount } from "../../test/browser/harness"

const surface = () => mount(`<div class="glass p-4">Example Studio Ltd</div>`)

afterEach(async () => {
  await commands.emulateMedia({
    contrast: null,
    forcedColors: null,
    colorScheme: null,
  })
  await commands.reduceTransparency(false)
  delete document.documentElement.dataset.surfaces
  await inTheme("light")
})

describe("glass", () => {
  test.each([
    {
      theme: "light",
      fill: "rgba(255, 255, 255, 0.2)",
      sheen: "rgba(255, 255, 255, 0.55) 14px 18px 40px -26px inset",
      edge: "rgba(255, 255, 255, 0.9) 0px 1px 0px 0px inset",
      lift: "rgba(20, 22, 30, 0.14) 0px 12px 30px -16px",
    },
    {
      theme: "dark",
      fill: "rgba(70, 70, 80, 0.26)",
      sheen: "rgba(255, 255, 255, 0.12) 14px 18px 40px -26px inset",
      edge: "rgba(255, 255, 255, 0.3) 0px 1px 0px 0px inset",
      lift: "rgba(0, 0, 0, 0.4) 0px 12px 30px -16px",
    },
  ] as const)(
    "$theme: see-through, blurred, with sheen, edge and lift",
    async ({ theme, fill, sheen, edge, lift }) => {
      await inTheme(theme)
      const style = getComputedStyle(surface())
      expect(style.backgroundColor).toBe(fill)
      expect(style.backdropFilter).toBe("blur(44px) saturate(1.7)")
      expect(style.boxShadow).toContain(sheen)
      expect(style.boxShadow).toContain(edge)
      expect(style.boxShadow).toContain(lift)
    }
  )

  test("a ring and the glass shadow draw together", () => {
    const el = mount(`<div class="glass ring-2 ring-[#64459c] p-4">Lead</div>`)
    const shadow = getComputedStyle(el).boxShadow
    expect(shadow).toContain("rgb(100, 69, 156) 0px 0px 0px 2px")
    expect(shadow).toContain(
      "rgba(255, 255, 255, 0.55) 14px 18px 40px -26px inset"
    )
    expect(shadow).toContain("rgba(255, 255, 255, 0.9) 0px 1px 0px 0px inset")
    expect(shadow).toContain("rgba(20, 22, 30, 0.14) 0px 12px 30px -16px")
  })

  test("even an important shadow-lg! keeps the sheen and edge", () => {
    const el = mount(`<div class="glass shadow-lg! p-4">Lead</div>`)
    const shadow = getComputedStyle(el).boxShadow
    expect(shadow).toContain("rgba(255, 255, 255, 0.9) 0px 1px 0px 0px inset")
    expect(shadow).toContain("rgba(20, 22, 30, 0.14) 0px 24px 60px -24px")
  })

  // Overlays are glass with shadow-lg (tokens.md): the bigger shadow takes
  // the lift's place, and the sheen and edge stay.
  test("shadow-lg replaces the lift, not the sheen and edge", () => {
    const el = mount(`<div class="glass shadow-lg p-4">Lead</div>`)
    const shadow = getComputedStyle(el).boxShadow
    expect(shadow).toContain(
      "rgba(255, 255, 255, 0.55) 14px 18px 40px -26px inset"
    )
    expect(shadow).toContain("rgba(255, 255, 255, 0.9) 0px 1px 0px 0px inset")
    expect(shadow).toContain("rgba(20, 22, 30, 0.14) 0px 24px 60px -24px")
    expect(shadow).not.toContain("0px 12px 30px -16px")
  })
})

describe("glass turns solid", () => {
  const solid = [
    { theme: "light", fill: "rgb(255, 255, 255)" },
    { theme: "dark", fill: "rgb(28, 29, 34)" },
  ] as const

  test.each(solid)(
    "$theme, with more contrast: solid, with a 2px edge",
    async ({ theme, fill }) => {
      await inTheme(theme)
      await commands.emulateMedia({ contrast: "more" })
      const style = getComputedStyle(surface())
      expect(style.backgroundColor).toBe(fill)
      expect(style.backdropFilter).toBe("none")
      const foreground =
        theme === "light" ? "rgb(17, 18, 22)" : "rgb(246, 246, 248)"
      expect(style.boxShadow).toContain(`${foreground} 0px 0px 0px 2px inset`)
    }
  )

  test("with more contrast, shadow-lg keeps the 2px edge", async () => {
    await commands.emulateMedia({ contrast: "more" })
    const el = mount(`<div class="glass shadow-lg p-4">Lead</div>`)
    const shadow = getComputedStyle(el).boxShadow
    expect(shadow).toContain("rgb(17, 18, 22) 0px 0px 0px 2px inset")
    expect(shadow).toContain("rgba(20, 22, 30, 0.14) 0px 24px 60px -24px")
    expect(shadow).not.toContain("14px 18px 40px -26px")
  })

  test.each(solid)(
    "$theme, with less transparency",
    async ({ theme, fill }) => {
      await inTheme(theme)
      await commands.reduceTransparency(true)
      const style = getComputedStyle(surface())
      expect(style.backgroundColor).toBe(fill)
      expect(style.backdropFilter).toBe("none")
    }
  )

  test("turns back when the setting is off again", async () => {
    await commands.reduceTransparency(true)
    await commands.reduceTransparency(false)
    expect(getComputedStyle(surface()).backdropFilter).toBe(
      "blur(44px) saturate(1.7)"
    )
  })

  test.each(solid)(
    "$theme, with the Solid surfaces switch on",
    async ({ theme, fill }) => {
      await inTheme(theme)
      document.documentElement.dataset.surfaces = "solid"
      const style = getComputedStyle(surface())
      expect(style.backgroundColor).toBe(fill)
      expect(style.backdropFilter).toBe("none")
    }
  )

  test("in a browser without backdrop-filter", () => {
    // No browser here lacks it, so read the rule the others would use: the
    // utility's nested @supports not (backdrop-filter).
    const nested = (rule: CSSRule): CSSRule[] =>
      "cssRules" in rule && rule.cssRules instanceof CSSRuleList
        ? [rule, ...[...rule.cssRules].flatMap(nested)]
        : [rule]
    const glass = [...document.styleSheets]
      .flatMap((sheet) => [...sheet.cssRules].flatMap(nested))
      .find(
        (rule): rule is CSSStyleRule =>
          rule instanceof CSSStyleRule && rule.selectorText === ".glass"
      )
    const fallback = [...(glass?.cssRules ?? [])].find(
      (rule): rule is CSSSupportsRule =>
        rule instanceof CSSSupportsRule &&
        /^not\s*\(\s*backdrop-filter/.test(rule.conditionText)
    )
    expect(fallback?.cssText).toContain("background-color: var(--glass-solid)")
  })
})

describe("glass under forced colours", () => {
  test("keeps an edge, as shadows are dropped", async () => {
    await commands.emulateMedia({ forcedColors: "active" })
    const style = getComputedStyle(surface())
    expect(style.outlineStyle).toBe("solid")
    expect(style.outlineWidth).toBe("1px")
    expect(style.outlineOffset).toBe("-1px")
  })

  // The theme chosen here can differ from the phone's own colours: light
  // edges on see-through day glass measured 2.1:1.
  test.each(["light", "dark"] as const)(
    "is solid in the system's colour, with no wallpaper behind it (%s)",
    async (theme) => {
      await inTheme(theme)
      await commands.emulateMedia({ forcedColors: "active" })
      const canvas = mount(`<div class="bg-[Canvas]">Canvas</div>`)
      const system = getComputedStyle(canvas).backgroundColor
      const style = getComputedStyle(surface())
      expect([style.backgroundColor, style.backdropFilter]).toEqual([
        system,
        "none",
      ])
      expect(getComputedStyle(document.body, "::before").backgroundImage).toBe(
        "none"
      )
    }
  )
})

describe("more contrast makes quiet text full strength (tokens.md, Glass)", () => {
  test.each(["light", "dark"] as const)("%s", async (theme) => {
    await inTheme(theme)
    await commands.emulateMedia({ contrast: "more" })
    const el = mount(
      `<p class="text-foreground">Lead <span class="text-muted-foreground">today</span> <span class="text-secondary-foreground">new</span></p>`
    )
    const full = getComputedStyle(el).color
    for (const span of el.querySelectorAll("span"))
      expect(getComputedStyle(span).color).toBe(full)
  })
})
