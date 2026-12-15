import { readFileSync } from "node:fs"
import { describe, expect, test } from "vite-plus/test"

// DN-13: docs/design/tokens.md is the source ("change a token here first,
// then in code"). These tests read its tables and check that
// src/styles/app.css says the same, so the two can't drift apart.
const doc = readFileSync("docs/design/tokens.md", "utf8")
const css = readFileSync("src/styles/app.css", "utf8")

/** Custom properties by the block that declares them (`:root`, `.dark`,
 *  `@theme`, `@theme inline`), whitespace collapsed, comments dropped. */
function declarations(source: string) {
  const blocks = new Map<string, Map<string, string>>()
  const text = source.replace(/\/\*[\s\S]*?\*\//g, "")
  const stack: string[] = []
  let start = 0
  const collect = (chunk: string) => {
    const match = /^\s*(--[\w*-]+)\s*:\s*([\s\S]*?);?\s*$/.exec(chunk)
    if (!match?.[1] || match[2] === undefined) return
    const selector = stack.join(" > ")
    const block = blocks.get(selector) ?? new Map<string, string>()
    block.set(match[1], match[2].trim().replace(/\s+/g, " "))
    blocks.set(selector, block)
  }
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (char === "{") {
      const head = text.slice(start, i).split(/[;}]/).at(-1) ?? ""
      stack.push(head.trim().replace(/\s+/g, " "))
      start = i + 1
    } else if (char === "}") {
      collect(text.slice(start, i))
      stack.pop()
      start = i + 1
    } else if (char === ";" && stack.length > 0) {
      collect(text.slice(start, i + 1))
      start = i + 1
    }
  }
  return blocks
}

const blocks = declarations(css)
const block = (selector: string) =>
  blocks.get(selector) ?? new Map<string, string>()
const root = block(":root")
const dark = block(".dark")
const theme = block("@theme")
const themeInline = block("@theme inline")

type Row = [string, string, string, string]

/** The body rows of the markdown table under a heading, as trimmed cells. */
function table(heading: string): Row[] {
  const at = doc.indexOf(`\n${heading}\n`)
  if (at < 0) throw new Error(`tokens.md has no "${heading}"`)
  const lines = doc.slice(at).split("\n").slice(1)
  const first = lines.findIndex((line) => line.startsWith("|"))
  const rows: Row[] = []
  for (const line of lines.slice(first)) {
    if (!line.startsWith("|")) break
    const [a = "", b = "", c = "", d = ""] = line
      .slice(1, -1)
      .split("|")
      .map((cell) => cell.trim())
    rows.push([a, b, c, d])
  }
  return rows.slice(2)
}

const code = (cell: string) => /`([^`]+)`/.exec(cell)?.[1] ?? ""

/** What tokens.md's Day or Night cell asks for: a value, `var(--x)` for
 *  "= x", or "" for a cell in words (each has its own test). */
function wanted(cell: string, day: string): string {
  if (cell === "same") return day
  const alias = /^= ([\w-]+)/.exec(cell)
  if (alias) return `var(--${alias[1]})`
  const value = code(cell)
  // "`… rgb(0 0 0 / 0.4)`" is half a value: the rest is the day cell's.
  if (value.includes("…")) return ""
  const plain = cell === `\`${value}\``
  const labelled = cell.startsWith("glass: `") || /^`[^`]+` \+ /.test(cell)
  return plain || labelled ? value : ""
}

const isColour = (value: string) => /^(#|rgb\()/.test(value)

/** How app.css must write a two-theme token: one `light-dark()` for a
 *  colour, else the day value in :root and the night one in .dark. */
function expected(day: string, night: string) {
  if (day === night) return { root: day, dark: undefined }
  if (isColour(day) && isColour(night))
    return { root: `light-dark(${day}, ${night})`, dark: undefined }
  return { root: day, dark: night }
}

const themed = [...table("## Colour"), ...table("## Glass *ours*")]
  .map(([token, dayCell, nightCell]) => {
    const day = wanted(dayCell, "")
    return { name: code(token), day, night: wanted(nightCell, day) }
  })
  .filter(({ name }) => name !== "" && !name.includes("…"))
const written = themed.filter(({ day, night }) => day !== "" && night !== "")

describe("app.css follows docs/design/tokens.md", () => {
  test.each(written)("$name", ({ name, day, night }) => {
    expect({ root: root.get(name), dark: dark.get(name) }).toEqual(
      expected(day, night)
    )
  })

  test("the tokens described in words each have their own test below", () => {
    expect(
      themed
        .filter(({ day, night }) => day === "" || night === "")
        .map(({ name }) => name)
    ).toEqual(["--glass-sheen", "--glass-edge", "--shadow-lift"])
  })

  test("--glass-sheen: light from the top left, 0.55 by day, 0.12 at night", () => {
    expect(root.get("--glass-sheen")).toBe(
      "inset 14px 18px 40px -26px light-dark(rgb(255 255 255 / 0.55), rgb(255 255 255 / 0.12))"
    )
  })

  test("--glass-edge: inset rims, top 0.9 / 0.3, left 0.45 / 0.12, all round 0.5 / 0.12", () => {
    expect(root.get("--glass-edge")).toBe(
      [
        "inset 0 1px 0 light-dark(rgb(255 255 255 / 0.9), rgb(255 255 255 / 0.3))",
        "inset 1px 0 0 light-dark(rgb(255 255 255 / 0.45), rgb(255 255 255 / 0.12))",
        "inset 0 0 0 1px light-dark(rgb(255 255 255 / 0.5), rgb(255 255 255 / 0.12))",
      ].join(", ")
    )
  })

  test("--shadow-lift: one shadow, its colour per theme (--shadow-color)", () => {
    const row = table("## Glass *ours*").find(
      ([token]) => code(token) === "--shadow-lift"
    )
    expect({
      day: code(row?.[1] ?? ""),
      colour: root.get("--shadow-color"),
      lift: root.get("--shadow-lift"),
    }).toEqual({
      day: "0 12px 30px -16px rgb(20 22 30 / 0.14)",
      colour: "light-dark(rgb(20 22 30 / 0.14), rgb(0 0 0 / 0.4))",
      lift: "0 12px 30px -16px var(--shadow-color)",
    })
  })

  test("--primary-sheen: day only, inset light, no gradient", () => {
    const flat = doc.replace(/\s+/g, " ")
    const day = /`--primary-sheen: ([^`]+)`/.exec(flat)?.[1] ?? ""
    // At night the fill is flat: every light turns transparent.
    const night = day.replace(
      /(rgb\([^)]*\)|#[0-9a-f]{6})/g,
      (colour) => `light-dark(${colour}, transparent)`
    )
    expect(day).toContain("inset 0 12px 14px -10px")
    expect(root.get("--primary-sheen")).toBe(night)
  })

  test("Tailwind gets every colour token as a colour utility", () => {
    const notColours = ["--glass-blur", "--glass-saturate", "--lens-sheen"]
    const colours = written
      .map(({ name }) => name)
      .filter((name) => !notColours.includes(name))
    expect(
      colours.map((name) => themeInline.get(`--color-${name.slice(2)}`))
    ).toEqual(colours.map((name) => `var(${name})`))
  })

  test("shadcn's ring offset is a colour, not a ring width (tokens.md, States)", () => {
    expect(themeInline.get("--color-ring-offset")).toBe("var(--ring-offset)")
  })

  test("Tailwind's defaults are cleared: only the tokens' values exist", () => {
    const spaces = ["color", "font", "text", "font-weight", "shadow"]
    spaces.push("radius", "ease")
    spaces.push("tracking", "leading", "blur")
    spaces.push("drop-shadow", "inset-shadow", "text-shadow")
    expect(spaces.map((space) => theme.get(`--${space}-*`))).toEqual(
      spaces.map(() => "initial")
    )
  })

  // tokens.md, Motion: colour and opacity changes use plain ease; small
  // state changes take --duration-fast. The bare transition class follows.
  test("the transition class uses the motion tokens, not Tailwind's", () => {
    expect({
      duration: theme.get("--default-transition-duration"),
      curve: theme.get("--default-transition-timing-function"),
    }).toEqual({ duration: "var(--duration-fast)", curve: "ease" })
  })

  test("Tailwind reads class names from src/ only, tests excluded", () => {
    const sources = css.match(/^@(import "tailwindcss"|source).*$/gm)
    expect(sources).toEqual([
      '@import "tailwindcss" source("..");',
      '@source not "../**/*.test.ts";',
      '@source not "../**/*.test.tsx";',
    ])
  })

  test.each(table("## Type"))(
    "type role %s",
    (role, sizeLine, weight, tracking) => {
      const name = code(role)
      const [size = "", line = ""] = sizeLine.split(" / ")
      expect({
        size: theme.get(`--text-${name}`),
        line: theme.get(`--text-${name}--line-height`),
        weight: theme.get(`--text-${name}--font-weight`),
        tracking: theme.get(`--text-${name}--letter-spacing`),
      }).toEqual({
        size: `${Number(size) / 16}rem`,
        line,
        weight,
        tracking: tracking.replace("−", "-").replace("+", ""),
      })
    }
  )

  test("three weights, one family with size-matched fallbacks", () => {
    expect({
      normal: theme.get("--font-weight-normal"),
      medium: theme.get("--font-weight-medium"),
      semibold: theme.get("--font-weight-semibold"),
      family: theme.get("--font-sans"),
    }).toEqual({
      normal: "400",
      medium: "500",
      semibold: "650",
      family:
        '"Hanken Grotesk Variable", "Hanken Grotesk Fallback", "Hanken Grotesk Fallback Android", ui-sans-serif, system-ui, sans-serif',
    })
  })

  test.each(table("## Shape").filter(([token]) => token.startsWith("`--")))(
    "radius %s",
    (token, value) => {
      const scale = /^calc\(var\(--radius\) \* ([\d.]+)\)$/.exec(
        themeInline.get(code(token)) ?? ""
      )?.[1]
      const px = Math.round(16 * Number(scale) * 10) / 10
      expect({ base: root.get("--radius"), px }).toEqual({
        base: "1rem",
        px: Number.parseFloat(value),
      })
    }
  )

  test.each(
    table("## Depth and layers").filter(([token]) =>
      token.startsWith("`shadow")
    )
  )("%s", (token, value) => {
    const alias = /^`(--[\w-]+)`/.exec(value)?.[1]
    expect(themeInline.get(`--${code(token)}`)).toBe(
      alias ? `var(${alias})` : code(value)
    )
  })

  test.each(table("## Motion").filter(([token]) => token.startsWith("`--")))(
    "%s",
    (token, value) => {
      const name = code(token)
      expect(theme.get(name) ?? root.get(name)).toBe(code(value) || value)
    }
  )
})
