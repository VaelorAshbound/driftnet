import { describe, expect, test } from "vite-plus/test"
import { cn, TYPE_SIZES } from "./utils"

// DN-13 T4: tokens.md's type sizes are font sizes, not colours. Without
// telling the merge so, `text-label` reads as a colour and a later
// `text-primary-foreground` silently drops it.
describe("cn knows the type tokens", () => {
  test.each(TYPE_SIZES)("text-%s survives a text colour", (size) => {
    expect(cn(`text-${size}`, "text-primary-foreground")).toBe(
      `text-${size} text-primary-foreground`
    )
  })

  test("the later type size wins, like any other font size", () => {
    expect(cn("text-label", "text-badge")).toBe("text-badge")
  })

  test("the list matches app.css's --text-* tokens", async () => {
    const { readFileSync } = await import("node:fs")
    const css = readFileSync("src/styles/app.css", "utf8")
    const tokens = [...css.matchAll(/^\s+--text-([a-z-]+):/gm)]
      .map((m) => m[1] ?? "")
      .filter((name) => !name.includes("--"))
    expect([...TYPE_SIZES].sort()).toEqual([...new Set(tokens)].sort())
  })
})
