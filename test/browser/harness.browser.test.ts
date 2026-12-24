import { afterEach, describe, expect, test } from "vite-plus/test"
import {
  axeBoth,
  edgeContrast,
  frames,
  inTheme,
  mount,
  pointContrast,
  slot,
  started,
  transitions,
  wallpaperReady,
  worstContrast,
} from "./harness.ts"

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

  test("a display: contents wrapper clips nothing, even with overflow set", async () => {
    // It has no box: an overflow on it must not cut its text to nothing.
    const el = mount(
      `<p class="p-4 text-body text-[#111216] bg-[#fff]">Seen <span class="contents overflow-hidden text-[#eee]">faint</span></p>`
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

// Review of PR #47: four more blind spots, each measured wrongly before.
// #eeeeee on white is 1.16; #111216 on white, 18.72.
describe("worstContrast measures text in form fields", () => {
  test.each([
    {
      what: "an input's value beside its label",
      html: `<div class="p-4 bg-[#fff]"><label class="text-body text-[#111216]">Name <input class="text-body text-[#eee] bg-[#fff]" value="Jordan Sample"></label></div>`,
    },
    {
      what: "an input with no other text",
      html: `<div class="p-4 bg-[#fff]"><input aria-label="Name" class="text-body text-[#eee] bg-[#fff]" value="Jordan Sample"></div>`,
    },
    {
      what: "a placeholder, in its own colour",
      html: `<div class="p-4 bg-[#fff]"><input aria-label="Name" class="text-body text-[#111216] placeholder:text-[#eee] bg-[#fff]" placeholder="Jordan Sample"></div>`,
    },
    {
      what: "a textarea's text",
      html: `<div class="p-4 bg-[#fff]"><textarea aria-label="Note" class="text-body text-[#eee] bg-[#fff]">Call back on Monday</textarea></div>`,
    },
    {
      what: "a select's chosen option",
      html: `<div class="p-4 bg-[#fff]"><select aria-label="Stage" class="text-body text-[#eee] bg-[#fff]"><option>Lead</option></select></div>`,
    },
  ])("$what", async ({ html }) => {
    expect(await worstContrast(mount(html))).toBeCloseTo(1.16, 1)
  })

  // Were the field's own glyphs left in the screenshot, dark text would
  // count as its own background and measure near 1.
  test.each([
    {
      what: "value",
      html: `<div class="p-4 bg-[#fff]"><input aria-label="Name" class="text-body text-[#111216] bg-[#fff]" value="Jordan Sample"></div>`,
    },
    {
      what: "placeholder",
      html: `<div class="p-4 bg-[#fff]"><input aria-label="Name" class="text-body placeholder:text-[#111216] bg-[#fff]" placeholder="Jordan Sample"></div>`,
    },
  ])("a field's $what is hidden before the screenshot", async ({ html }) => {
    expect(await worstContrast(mount(html))).toBeCloseTo(18.72, 1)
  })

  test("an empty field without a placeholder has no text to measure", async () => {
    const el = mount(
      `<div class="p-4 bg-[#fff]"><label class="text-body text-[#111216]">Name <input class="text-body text-[#eee] bg-[#fff]"></label></div>`
    )
    expect(await worstContrast(el)).toBeCloseTo(18.72, 1)
  })
})

describe("worstContrast and text drawn by CSS", () => {
  test("text in ::after is refused, not passed unmeasured", async () => {
    const el = mount(
      `<p class="p-4 bg-[#fff] text-body text-[#111216] after:content-['*'] after:text-[#eee]">Name</p>`
    )
    await expect(worstContrast(el)).rejects.toThrow(/::after/)
  })

  test("an empty ::before (a shape, no text) is fine", async () => {
    const el = mount(
      `<p class="p-4 bg-[#fff] text-body text-[#111216] before:content-[''] before:inline-block before:size-2 before:bg-[#111216]">Name</p>`
    )
    expect(await worstContrast(el)).toBeCloseTo(18.72, 1)
  })
})

describe("worstContrast measures only what is drawn", () => {
  test("truncated text is measured inside its box, not over its neighbour", async () => {
    const el = mount(
      `<div class="flex p-4 bg-[#fff]"><span class="w-16 truncate text-body text-[#111216]">Example Studio Ltd</span><span class="h-6 w-24 bg-[#111216]"></span></div>`
    )
    expect(await worstContrast(el)).toBeCloseTo(18.72, 1)
  })

  test("text hidden with visibility is not measured", async () => {
    const el = mount(
      `<p class="p-4 bg-[#fff] text-body text-[#111216]">Seen <span class="invisible text-[#eee]">hidden</span></p>`
    )
    expect(await worstContrast(el)).toBeCloseTo(18.72, 1)
  })

  test("an icon hidden with visibility is not measured", async () => {
    const el = mount(
      `<p class="p-4 bg-[#fff] text-body text-[#111216]">Seen <svg viewBox="0 0 16 16" class="invisible size-4 text-[#eee]" aria-hidden="true"><rect width="16" height="16" fill="currentColor"/></svg></p>`
    )
    expect(await worstContrast(el)).toBeCloseTo(18.72, 1)
  })

  test("an icon inside screen-reader-only text is not measured", async () => {
    const el = mount(
      `<p class="p-4 bg-[#fff] text-body text-[#111216]">Seen <span class="sr-only"><svg viewBox="0 0 16 16" class="size-4 text-[#eee]" aria-hidden="true"><rect width="16" height="16" fill="currentColor"/></svg></span></p>`
    )
    expect(await worstContrast(el)).toBeCloseTo(18.72, 1)
  })
})

// Review of PR #48: more cases measured wrongly, each probed in Chromium.
// Same pairs: #eeeeee on white 1.16, #111216 on white (or white on #111216)
// 18.72.
describe("worstContrast and fields without text", () => {
  test.each([
    { type: "checkbox", extra: "" },
    { type: "checkbox", extra: "switch" },
    { type: "radio", extra: "" },
    { type: "range", extra: "" },
    { type: "color", extra: "" },
  ])("a $type $extra input is a control, not text", async ({ type, extra }) => {
    const el = mount(
      `<div class="p-4 bg-[#111216]"><label class="text-body text-[#fff]">Remind me <input type="${type}" ${extra} class="text-[#fff]"></label></div>`
    )
    expect(await worstContrast(el)).toBeCloseTo(18.72, 1)
  })

  test("a date input is refused: its picker icon sits in the text box", async () => {
    const el = mount(
      `<div class="p-4 bg-[#fff]"><input type="date" aria-label="Due" class="text-body text-[#111216]" value="2026-12-15"></div>`
    )
    await expect(worstContrast(el)).rejects.toThrow(/type="date"/)
  })

  test("a list box (select with size) is refused: it draws several options", async () => {
    const el = mount(
      `<div class="p-4 bg-[#fff]"><select size="3" aria-label="Stage" class="text-body text-[#111216]"><option>Lead</option><option>Won</option></select></div>`
    )
    await expect(worstContrast(el)).rejects.toThrow(/list box/)
  })

  test("the field's text is measured inside its padding, not over an icon there", async () => {
    // An icon drawn as a background in the left padding. (In an input,
    // clip() already cuts to the content box: Chrome counts the padding in
    // an input's clientLeft, not in a textarea's.)
    const el = mount(
      `<div class="p-4 bg-[#fff]"><textarea aria-label="Note" class="resize-none pl-10 text-body text-[#111216] bg-[linear-gradient(to_right,#111216_2rem,#fff_2rem)]">Call back on Monday</textarea></div>`
    )
    expect(await worstContrast(el)).toBeCloseTo(18.72, 1)
  })

  test("a value of spaces hides the placeholder, so its colour is not read", async () => {
    const el = mount(
      `<div class="p-4 bg-[#fff]"><label class="text-body text-[#111216]">Name <input class="text-body text-[#111216] placeholder:text-[#eee] bg-[#fff]" value="  " placeholder="Jordan Sample"></label></div>`
    )
    expect(await worstContrast(el)).toBeCloseTo(18.72, 1)
  })
})

describe("worstContrast and transparent text", () => {
  test("a transparent input over code slots (Input OTP) is not measured", async () => {
    const el = mount(
      `<div class="relative flex gap-2 p-4 bg-[#fff] text-body text-[#111216]"><span>4</span><span>2</span><input aria-label="Code" class="absolute inset-0 bg-transparent text-transparent" value="42"></div>`
    )
    expect(await worstContrast(el)).toBeCloseTo(18.72, 1)
  })

  test("text-transparent text is not measured", async () => {
    const el = mount(
      `<p class="p-4 bg-[#fff] text-body text-[#111216]">Seen <span class="text-transparent">unseen</span></p>`
    )
    expect(await worstContrast(el)).toBeCloseTo(18.72, 1)
  })

  test("gradient text (clipped background) is refused", async () => {
    const el = mount(
      `<p class="p-4 bg-[#fff] text-body text-[#111216]">Seen <span class="bg-linear-to-r from-[#eee] to-[#ddd] bg-clip-text text-transparent">faint</span></p>`
    )
    await expect(worstContrast(el)).rejects.toThrow(/background-clip/)
  })

  test("-webkit-text-fill-color wins over color", async () => {
    const el = mount(
      `<p class="p-4 bg-[#fff] text-body text-[#111216]">Seen <span class="[-webkit-text-fill-color:#eee]">faint</span></p>`
    )
    expect(await worstContrast(el)).toBeCloseTo(1.16, 1)
  })
})

describe("worstContrast clips only by real containing boxes", () => {
  test("absolute text escaping an overflow box is still measured", async () => {
    const el = mount(
      `<div class="relative h-24 p-4 bg-[#fff] text-body text-[#111216]">Seen<div class="size-6 overflow-hidden"><span class="absolute top-4 left-24 text-[#eee]">faint</span></div></div>`
    )
    expect(await worstContrast(el)).toBeCloseTo(1.16, 1)
  })

  test("fixed text escaping an overflow box is still measured", async () => {
    const el = mount(
      `<div class="h-24 p-4 bg-[#fff] text-body text-[#111216] [transform:translateX(0)]">Seen<div class="size-6 overflow-hidden"><span class="fixed top-4 left-24 text-[#eee]">faint</span></div></div>`
    )
    expect(await worstContrast(el)).toBeCloseTo(1.16, 1)
  })

  test("absolute text is clipped by an overflow box that contains it", async () => {
    const el = mount(
      `<div class="h-24 p-4 bg-[#fff] text-body text-[#111216]">Seen<div class="relative size-6 overflow-hidden"><span class="absolute top-0 left-16 text-[#eee]">faint</span></div></div>`
    )
    expect(await worstContrast(el)).toBeCloseTo(18.72, 1)
  })

  test("overflow on an inline element clips nothing", async () => {
    const el = mount(
      `<p class="p-4 bg-[#fff] text-body text-[#111216]">Seen <span class="overflow-hidden text-[#eee]">faint</span></p>`
    )
    expect(await worstContrast(el)).toBeCloseTo(1.16, 1)
  })
})

// Recheck of PR #48: the containing box, gradient children, and branches
// no test covered.
describe("worstContrast finds the real containing box", () => {
  test("a display: contents relative wrapper contains nothing", async () => {
    const el = mount(
      `<div class="relative h-24 p-4 bg-[#fff] text-body text-[#111216]">Seen<div class="size-6 overflow-hidden"><span class="contents relative"><span class="absolute top-4 left-24 text-[#eee]">faint</span></span></div></div>`
    )
    expect(await worstContrast(el)).toBeCloseTo(1.16, 1)
  })

  test("a transform on an inline element contains no absolute box", async () => {
    const el = mount(
      `<div class="relative h-24 p-4 bg-[#fff] text-body text-[#111216]">Seen<div class="size-6 overflow-hidden"><span class="[transform:translateX(0)]"><span class="absolute top-4 left-24 text-[#eee]">faint</span></span></div></div>`
    )
    expect(await worstContrast(el)).toBeCloseTo(1.16, 1)
  })

  test("a transform on an inline element contains no fixed box", async () => {
    const el = mount(
      `<div class="h-24 p-4 bg-[#fff] text-body text-[#111216] [transform:translateX(0)]">Seen<div class="size-6 overflow-hidden"><span class="[transform:translateX(0)]"><span class="fixed top-4 left-24 text-[#eee]">faint</span></span></div></div>`
    )
    expect(await worstContrast(el)).toBeCloseTo(1.16, 1)
  })

  test("a filter on a display: contents element contains no fixed box", async () => {
    // Chrome computes its transform to none but keeps filter and contain.
    const el = mount(
      `<div class="h-24 p-4 bg-[#fff] text-body text-[#111216] [transform:translateX(0)]">Seen<div class="size-6 overflow-hidden"><span class="contents [filter:blur(0)]"><span class="fixed top-4 left-24 text-[#eee]">faint</span></span></div></div>`
    )
    expect(await worstContrast(el)).toBeCloseTo(1.16, 1)
  })

  test("an inline relative element does contain an absolute box", async () => {
    const el = mount(
      `<div class="h-24 p-4 bg-[#fff] text-body text-[#111216]">Seen<div class="size-6 overflow-hidden"><span class="relative"><span class="absolute top-4 left-24 text-[#eee]">faint</span></span></div></div>`
    )
    expect(await worstContrast(el)).toBeCloseTo(18.72, 1)
  })

  test.each([
    "[transform:translateX(0)]",
    "[translate:0]",
    "[scale:1]",
    "[rotate:0deg]",
    "[perspective:10px]",
    "[filter:blur(0)]",
    "[backdrop-filter:blur(0)]",
    "[contain:layout]",
  ])("%s on an overflow box makes it contain a fixed box", async (holds) => {
    // So the box clips it: placed outside, the faint text is not drawn.
    const el = mount(
      `<div class="h-24 p-4 bg-[#fff] text-body text-[#111216]">Seen<div class="size-6 overflow-hidden ${holds}"><span class="fixed top-4 left-24 text-[#eee]">faint</span></div></div>`
    )
    expect(await worstContrast(el)).toBeCloseTo(18.72, 1)
  })

  test("contain: paint clips like overflow", async () => {
    const el = mount(
      `<div class="h-24 p-4 bg-[#fff] text-body text-[#111216]">Seen<div class="size-6 [contain:paint]"><div class="ml-10 text-[#eee]">faint</div></div></div>`
    )
    expect(await worstContrast(el)).toBeCloseTo(18.72, 1)
  })
})

describe("worstContrast refuses ink it can't measure", () => {
  test("gradient text is refused on a child of the clipped element too", async () => {
    const el = mount(
      `<p class="p-4 bg-[#fff] text-body text-[#111216]">Seen <span class="bg-linear-to-r from-[#eee] to-[#ddd] bg-clip-text text-transparent"><strong>faint</strong></span></p>`
    )
    await expect(worstContrast(el)).rejects.toThrow(/background-clip/)
  })

  test("outlined text (-webkit-text-stroke) is refused", async () => {
    const el = mount(
      `<p class="p-4 bg-[#fff] text-body text-[#111216]">Seen <span class="text-transparent [-webkit-text-stroke:1px_#eee]">faint</span></p>`
    )
    await expect(worstContrast(el)).rejects.toThrow(/stroke/)
  })
})

describe("worstContrast and more fields", () => {
  test("a submit input with no value is measured by its default label", async () => {
    const el = mount(
      `<div class="p-4 bg-[#fff]"><input type="submit" class="text-body text-[#eee] bg-[#fff]"></div>`
    )
    expect(await worstContrast(el)).toBeCloseTo(1.16, 1)
  })

  test("a select with multiple is refused as a list box", async () => {
    const el = mount(
      `<div class="p-4 bg-[#fff]"><select multiple aria-label="Stage" class="text-body text-[#111216]"><option>Lead</option></select></div>`
    )
    await expect(worstContrast(el)).rejects.toThrow(/list box/)
  })

  test("a bordered field's text is measured inside border and padding", async () => {
    // The icon is drawn from the padding box's edge, inside the border.
    const el = mount(
      `<div class="p-4 bg-[#fff]"><textarea aria-label="Note" class="resize-none border-8 border-[#fff] pl-10 text-body text-[#111216] bg-[linear-gradient(to_right,#111216_2.5rem,#fff_2.5rem)]">Call back on Monday</textarea></div>`
    )
    expect(await worstContrast(el)).toBeCloseTo(18.72, 1)
  })
})

describe("worstContrast and visibility", () => {
  test("an invisible display: contents element hides its text", async () => {
    const el = mount(
      `<p class="p-4 bg-[#fff] text-body text-[#111216]">Seen <span class="contents invisible text-[#eee]">hidden</span></p>`
    )
    expect(await worstContrast(el)).toBeCloseTo(18.72, 1)
  })

  test("a visible display: contents element inside an invisible one shows", async () => {
    const el = mount(
      `<p class="p-4 bg-[#fff] text-body text-[#111216]">Seen <span class="invisible">hidden <span class="contents visible text-[#eee]">faint</span></span></p>`
    )
    expect(await worstContrast(el)).toBeCloseTo(1.16, 1)
  })
})

describe("worstContrast and other CSS-drawn content", () => {
  test("a list marker is refused", async () => {
    const el = mount(
      `<ul class="list-disc p-8 bg-[#fff] text-body text-[#111216] marker:text-[#eee]"><li>Lead</li></ul>`
    )
    await expect(worstContrast(el)).rejects.toThrow(/marker/)
  })

  test("a list without markers is fine", async () => {
    const el = mount(
      `<ul class="p-4 bg-[#fff] text-body text-[#111216]"><li>Lead</li></ul>`
    )
    expect(await worstContrast(el)).toBeCloseTo(18.72, 1)
  })

  test("nor does an empty marker draw anything; one with text is refused", async () => {
    const list = (marker: string) =>
      mount(
        `<ul class="p-4 bg-[#fff] text-body text-[#111216]" style="list-style-type: '${marker}'"><li>Lead</li></ul>`
      )
    expect(await worstContrast(list(""))).toBeCloseTo(18.72, 1)
    await expect(worstContrast(list("-"))).rejects.toThrow(/marker/)
  })

  test("::after set to display: none draws nothing", async () => {
    const el = mount(
      `<p class="p-4 bg-[#fff] text-body text-[#111216] after:hidden after:content-['*']">Name</p>`
    )
    expect(await worstContrast(el)).toBeCloseTo(18.72, 1)
  })

  test("a hidden element's ::after draws nothing", async () => {
    const el = mount(
      `<p class="p-4 bg-[#fff] text-body text-[#111216]">Name <span class="hidden after:content-['*']"></span></p>`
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

// DN-13 T6: a control's edge against what is just outside it (WCAG 1.4.11,
// 3:1). #767676 on white is the textbook 4.54:1.
describe("edgeContrast", () => {
  const field = (edge: string, extra = "") =>
    mount(
      `<div class="bg-[#fff] p-4"><div data-edge class="h-12 w-40 border ${edge} ${extra}"></div></div>`
    )
  const measure = (el: HTMLElement) =>
    edgeContrast(el.querySelector<HTMLElement>("[data-edge]") ?? el, el)

  test("a #767676 edge on white measures 4.54", async () => {
    expect(await measure(field("border-[#767676]"))).toBeCloseTo(4.54, 1)
  })

  test("an edge the colour of the page measures 1", async () => {
    expect(await measure(field("border-[#fff]"))).toBeCloseTo(1, 2)
  })

  test("the weakest side wins", async () => {
    const el = field("border-[#767676] border-l-[#dddddd]")
    expect(await measure(el)).toBeCloseTo(1.36, 1)
  })

  test("rounded corners are skipped, not read as a faint edge", async () => {
    const el = field("border-[#767676]", "rounded-2xl")
    expect(await measure(el)).toBeCloseTo(4.54, 1)
  })

  test("a translucent edge is read as drawn, over the field's own fill", async () => {
    // 50% black over white blends to #7f7f7f: 4.00:1.
    const el = field("border-[rgb(0_0_0/0.5)] bg-[#fff]")
    expect(await measure(el)).toBeCloseTo(4, 1)
  })

  test("what is outside counts, not only the page colour", async () => {
    const el = mount(
      `<div class="bg-[linear-gradient(to_bottom,#fff_50%,#767676_50%)] p-4"><div data-edge class="h-12 w-40 border border-[#767676]"></div></div>`
    )
    expect(await measure(el)).toBeCloseTo(1, 1)
  })

  test.each([0.25, 0.5, 0.75])(
    "a control %spx off the pixel grid measures the same",
    async (off) => {
      const el = mount(
        `<div class="bg-[#fff] p-4"><div data-edge class="relative h-12 w-40 border border-[#767676]"></div></div>`
      )
      const control = el.querySelector<HTMLElement>("[data-edge]") ?? el
      control.style.top = `${off}px`
      control.style.left = `${off}px`
      expect(await measure(el)).toBeCloseTo(4.54, 1)
    }
  )

  test.each([0.25, 0.5, 0.75])(
    "surroundings %spx off the pixel grid measure the same",
    async (off) => {
      const el = field("border-[#767676]")
      el.style.position = "relative"
      el.style.width = "300px"
      el.style.top = `${off}px`
      el.style.left = `${off}px`
      expect(await measure(el)).toBeCloseTo(4.54, 1)
    }
  )

  test("needs room around the control", async () => {
    const el = mount(
      `<div class="bg-[#fff]"><div data-edge class="h-12 w-40 border border-[#000]"></div></div>`
    )
    await expect(measure(el)).rejects.toThrow("room")
  })
})

describe("pointContrast", () => {
  const halves = () =>
    mount(
      `<div class="h-10 w-40 bg-[linear-gradient(to_right,#fff_50%,#767676_50%)]"></div>`
    )

  test("two points of a control against each other, in either order", async () => {
    const el = halves()
    expect(await pointContrast(el, [20, 20], [140, 20])).toBeCloseTo(4.54, 1)
    expect(await pointContrast(el, [140, 20], [20, 20])).toBeCloseTo(4.54, 1)
  })

  test("two points on one colour measure 1", async () => {
    expect(await pointContrast(halves(), [20, 5], [60, 30])).toBeCloseTo(1, 2)
  })

  test.each([
    [-1, 5],
    [5, -1],
    [160, 5],
    [5, 40],
  ])("a point outside the element (%s, %s) is refused", async (x, y) => {
    await expect(pointContrast(halves(), [x, y], [20, 20])).rejects.toThrow(
      "outside"
    )
  })
})

// No padding above or below its text, so the content box touches the edge.
test.each([0.25, 0.5, 0.75])(
  "worstContrast leaves out a field's own edge, %spx off the pixel grid",
  async (off) => {
    const el = mount(
      `<div class="bg-[#fff] p-4"><select aria-label="Stage" class="relative h-12 w-40 appearance-none border border-[#111216] bg-[#fff] px-2 text-[#767676]"><option>Won</option></select></div>`
    )
    const field = el.querySelector("select")
    if (field) field.style.top = `${off}px`
    expect(await worstContrast(el)).toBeCloseTo(4.54, 1)
  }
)

describe("what a screenshot draws wrong", () => {
  test.each(["light", "dark"] as const)(
    "a part of a glass surface measures as it does in the whole (%s)",
    async (theme) => {
      const el = mount(
        `<div class="p-4"><div class="glass rounded-xl p-16"><p>Larkhaven</p></div></div>`
      )
      await inTheme(theme)
      await wallpaperReady()
      const part = el.querySelector("p") ?? el
      expect(await worstContrast(part)).toBe(await worstContrast(el))
    }
  )

  test("a part drawn outside its glass is refused", async () => {
    const el = mount(
      `<div class="p-16"><div class="glass relative p-4">Larkhaven<p class="absolute -top-12 left-0">New</p></div></div>`
    )
    const part = el.querySelector("p") ?? el
    await expect(worstContrast(part)).rejects.toThrow("outside the glass")
  })

  test("an element taller than the screen is refused", async () => {
    const el = mount(`<div class="h-[2000px] bg-[#fff]">Larkhaven</div>`)
    await expect(worstContrast(el)).rejects.toThrow("taller than the screen")
  })
})

// Taking the screenshot scrolls the element into view.
describe("an element below the fold", () => {
  const below = (html: string) => {
    const el = mount(
      `<div><div class="h-[1500px]"></div><div data-slot="target">${html}</div></div>`
    )
    scrollTo(0, 0)
    return slot(el, "target")
  }

  test("worstContrast measures it the same", async () => {
    const el = below(
      `<div class="bg-[#fff] p-4"><p class="text-[#767676]">Larkhaven</p></div>`
    )
    expect(await worstContrast(el)).toBeCloseTo(4.54, 1)
  })

  test("edgeContrast measures it the same", async () => {
    const el = below(
      `<div class="bg-[#fff] p-4"><div data-edge class="h-12 w-40 border border-[#767676]"></div></div>`
    )
    const control = el.querySelector<HTMLElement>("[data-edge]") ?? el
    expect(await edgeContrast(control, el)).toBeCloseTo(4.54, 1)
  })

  test("pointContrast measures it the same", async () => {
    const el = below(
      `<div class="h-10 w-40 bg-[linear-gradient(to_right,#fff_50%,#767676_50%)]"></div>`
    )
    expect(await pointContrast(el, [20, 20], [140, 20])).toBeCloseTo(4.54, 1)
  })
})

describe("started", () => {
  const quick = async () => {
    const el = mount(
      `<p id="quick" class="transition-opacity duration-[20ms] ease-linear data-gone:opacity-0">Gone</p>`
    )
    // Drawn once, or there is nothing to change from.
    await frames()
    return el
  }
  const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

  test("catches a transition that is over before anyone looks", async () => {
    const el = await quick()
    const exit = await started("#quick", async () => {
      el.dataset.gone = ""
      await wait(100)
    })
    expect(transitions(el)).toEqual([])
    expect(exit.transitions).toEqual([
      { property: "opacity", duration: 20, easing: "linear" },
    ])
    expect(exit.fadesTo).toBe("0")
  })

  test("still knows where an element was that is gone since", async () => {
    const el = await quick()
    const { x, y, width } = el.getBoundingClientRect()
    const exit = await started(el, async () => {
      el.dataset.gone = ""
      await wait(50)
      el.remove()
      await wait(50)
    })
    expect(exit.box).toMatchObject({ x, y, width })
    expect(exit.scale).toBe("none")
  })

  test("says so when nothing starts", async () => {
    await quick()
    await expect(started("#quick", async () => {})).rejects.toThrow(
      "no transition"
    )
  })
})
