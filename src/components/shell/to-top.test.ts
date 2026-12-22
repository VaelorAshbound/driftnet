import { describe, expect, test } from "vite-plus/test"
import { toTop } from "./to-top.ts"

const PLAIN = { altKey: false, ctrlKey: false, metaKey: false, shiftKey: false }

function tap(current: string | null, keys = {}, reduced = false) {
  const scrolls: ScrollToOptions[] = []
  let kept = false
  toTop(
    {
      ...PLAIN,
      ...keys,
      currentTarget: {
        getAttribute: (name) => (name === "aria-current" ? current : null),
      },
      preventDefault: () => {
        kept = true
      },
    },
    {
      matchMedia: (query) => ({
        matches: reduced && query === "(prefers-reduced-motion: reduce)",
      }),
      scrollTo: (options) => scrolls.push(options),
    }
  )
  return { scrolls, kept }
}

describe("toTop", () => {
  test("the tab you're on: smoothly to its top, and kept from the router", () => {
    expect(tap("page")).toEqual({
      scrolls: [{ top: 0, behavior: "smooth" }],
      kept: true,
    })
  })

  test("under reduced motion: at once", () => {
    expect(tap("page", {}, true).scrolls).toEqual([
      { top: 0, behavior: "instant" },
    ])
  })

  test("another tab: the router opens it, nothing scrolls here", () => {
    expect(tap(null)).toEqual({ scrolls: [], kept: false })
  })

  test.each(["altKey", "ctrlKey", "metaKey", "shiftKey"])(
    "with %s it stays the browser's own (a new tab or window)",
    (key) => {
      expect(tap("page", { [key]: true })).toEqual({ scrolls: [], kept: false })
    }
  )
})
