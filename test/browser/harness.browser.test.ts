import { afterEach, describe, expect, test } from "vite-plus/test"
import { axeBoth, inTheme, mount, slot, worstContrast } from "./harness.ts"

// DN-13 T3: the two checks every kit component goes through, proven here
// on pairs whose ratio tokens.md lists (Contrast, "Token pairs on solid
// colours", exact) and on pairs that must fail.
afterEach(() => inTheme("light"))

describe("worstContrast reproduces tokens.md's measured ratios", () => {
  test.each([
    { classes: "bg-background text-foreground", light: 14.99, dark: 18.63 },
    { classes: "bg-glass-solid text-foreground", light: 18.72, dark: 15.59 },
    { classes: "bg-glass-solid text-brand", light: 7.31, dark: 10.01 },
  ])("$classes: $light by day, $dark at night", async (pair) => {
    const el = mount(`<p class="p-4 text-body ${pair.classes}">Leads today</p>`)
    await inTheme("light")
    expect(await worstContrast(el)).toBeCloseTo(pair.light, 1)
    await inTheme("dark")
    expect(await worstContrast(el)).toBeCloseTo(pair.dark, 1)
  })
})

describe("worstContrast takes the worst pixel, not an average", () => {
  test("text over two backgrounds measures against the weaker one", async () => {
    // #111216 on white is 18.72; on #8a8a8a, 5.42. Centred, the words sit
    // over both halves.
    const el = mount(
      `<p class="p-4 text-center text-body text-[#111216] bg-[linear-gradient(to_right,#fff_50%,#8a8a8a_50%)]">Two halves</p>`
    )
    expect(await worstContrast(el)).toBeCloseTo(5.42, 1)
  })

  test("a failing pair measures as failing", async () => {
    // #8a8a8a on white: 3.45, under the 4.5 floor for body text.
    const el = mount(
      `<p class="p-4 text-body text-[#8a8a8a] bg-[#fff]">Faint text</p>`
    )
    expect(await worstContrast(el)).toBeCloseTo(3.45, 1)
  })

  test("text the screenshot would show is hidden first", async () => {
    // Were the glyphs left in, their own pixels would count as background
    // and the ratio would drop towards 1.
    const el = mount(
      `<p class="p-4 text-display text-foreground bg-background">WWWW</p>`
    )
    expect(await worstContrast(el)).toBeCloseTo(14.99, 1)
  })
})

// T4: a component is more than its text. Only the pixels under each
// piece of text or icon count, each in its own colour.
describe("worstContrast measures where text and icons are drawn", () => {
  test("a border in the text's own colour is not a background", async () => {
    const el = mount(
      `<p class="p-4 text-body border-4 border-[#111216] text-[#111216] bg-[#fff]">Edge</p>`
    )
    expect(await worstContrast(el)).toBeCloseTo(18.72, 1)
  })

  test("each piece of text is measured in its own colour", async () => {
    const el = mount(
      `<p class="p-4 text-body text-[#111216] bg-[#fff]">Dark <span class="text-[#8a8a8a]">faint</span></p>`
    )
    expect(await worstContrast(el)).toBeCloseTo(3.45, 1)
  })

  test("an icon is measured in its colour", async () => {
    const el = mount(
      `<p class="p-4 text-[#8a8a8a] bg-[#fff]"><svg viewBox="0 0 16 16" class="size-4" aria-hidden="true"><rect width="16" height="16" fill="currentColor"/></svg></p>`
    )
    expect(await worstContrast(el)).toBeCloseTo(3.45, 1)
  })

  // Review of PR #46: both measured 18.72 before.
  test("text in a display: contents wrapper is measured", async () => {
    // #eeeeee on white: 1.16. The wrapper has no box of its own.
    const el = mount(
      `<p class="p-4 text-body text-[#111216] bg-[#fff]">Seen <span class="contents text-[#eee]">faint</span></p>`
    )
    expect(await worstContrast(el)).toBeCloseTo(1.16, 1)
  })

  test("faded text is refused, not measured at full strength", async () => {
    // Opacity fades the text and whatever it sits on together, so its
    // colour alone says nothing (WCAG exempts disabled controls).
    const el = mount(
      `<div class="p-4 bg-[#fff]"><p class="opacity-30 text-body text-[#111216]">Faded</p></div>`
    )
    await expect(worstContrast(el)).rejects.toThrow(/opacity/)
  })

  test("an icon under a faded ancestor is refused too", async () => {
    const el = mount(
      `<div class="p-4 bg-[#fff] opacity-50"><svg viewBox="0 0 16 16" class="size-4" aria-hidden="true"><rect width="16" height="16" fill="currentColor"/></svg></div>`
    )
    await expect(worstContrast(el)).rejects.toThrow(/opacity/)
  })

  test("text only a screen reader gets is not measured", async () => {
    const el = mount(
      `<p class="p-4 text-body text-[#111216] bg-[#fff]">Seen <span class="sr-only text-[#fff]">read aloud</span></p>`
    )
    expect(await worstContrast(el)).toBeCloseTo(18.72, 1)
  })
})

describe("axeBoth", () => {
  test("a token pair passes in both themes", async () => {
    const el = mount(
      `<p class="p-4 text-body bg-background text-foreground">Leads today</p>`
    )
    expect(await axeBoth(el)).toEqual({ light: [], dark: [] })
  })

  test("a failing pair is a violation in both themes", async () => {
    const el = mount(
      `<p class="p-4 text-body text-[#8a8a8a] bg-[#fff]">Faint text</p>`
    )
    const found = await axeBoth(el)
    expect(found.light).toEqual([expect.stringMatching(/^color-contrast: /)])
    expect(found.dark).toEqual([expect.stringMatching(/^color-contrast: /)])
  })

  // axe can't judge text over a gradient: it answers "incomplete", which
  // counts as a finding (tokens.md, rule 4: no gradient behind text).
  test("text over a gradient is reported as needing review", async () => {
    const el = mount(
      `<p class="p-4 text-center text-body text-[#111216] bg-[linear-gradient(to_right,#fff_50%,#8a8a8a_50%)]">Two halves</p>`
    )
    const found = await axeBoth(el)
    expect(found.light).toEqual([expect.stringMatching(/^color-contrast: /)])
  })

  test("a pair that fails only at night is caught at night", async () => {
    // Muted text with no dark value: #2e3038 on the night background.
    const el = mount(
      `<p class="p-4 text-body bg-background text-[#2e3038]">Night only</p>`
    )
    const found = await axeBoth(el)
    expect(found.light).toEqual([])
    expect(found.dark).toEqual([expect.stringMatching(/^color-contrast: /)])
  })
})

describe("slot", () => {
  test("finds the slot inside, or the element itself", () => {
    const inside = mount(`<div><span data-slot="badge">Due</span></div>`)
    expect(slot(inside, "badge").localName).toBe("span")
    const itself = mount(`<button data-slot="button">Send</button>`)
    expect(slot(itself, "button")).toBe(itself)
  })

  test("says what is missing", () => {
    expect(() => slot(mount(`<div></div>`), "badge")).toThrow("no badge drawn")
  })
})
