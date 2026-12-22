import { describe, expect, test } from "vite-plus/test"
import { goBack } from "./go-back.ts"

const PLAIN = { altKey: false, ctrlKey: false, metaKey: false, shiftKey: false }
const SITE = "https://app.example.com"

/** A tap on the arrow to /more, after these pages of the app. */
function tap(before: (string | null)[] | undefined, keys = {}) {
  const steps: string[] = []
  const entries = before?.map((path) => ({ url: path && SITE + path }))
  goBack(
    {
      ...PLAIN,
      ...keys,
      currentTarget: { href: `${SITE}/more` },
      preventDefault: () => steps.push("kept from the router"),
    },
    {
      navigation: entries && {
        entries: () => [...entries, { url: `${SITE}/more/jobs` }],
        currentEntry: { index: entries.length },
      },
      history: { back: () => steps.push("back") },
    }
  )
  return steps
}

const BACK = ["kept from the router", "back"]

describe("goBack", () => {
  test("the page before is the one the arrow names: go back to it", () => {
    expect(tap(["/", "/more"])).toEqual(BACK)
  })

  test("with a query or a hash it's still that page", () => {
    expect(tap(["/more?from=push#jobs"])).toEqual(BACK)
  })

  test.each([
    ["another page came before", ["/more", "/leads"]],
    ["it opened here", []],
    ["the browser hides that page's address", [null]],
    ["the browser can't tell (no Navigation API)", undefined],
  ])("%s: an ordinary link", (_, before) => {
    expect(tap(before)).toEqual([])
  })

  test("before the browser knows its own place: an ordinary link", () => {
    const steps: string[] = []
    goBack(
      {
        ...PLAIN,
        currentTarget: { href: `${SITE}/more` },
        preventDefault: () => steps.push("kept"),
      },
      {
        navigation: {
          entries: () => [{ url: `${SITE}/more` }],
          currentEntry: null,
        },
        history: { back: () => steps.push("back") },
      }
    )
    expect(steps).toEqual([])
  })

  test.each(["altKey", "ctrlKey", "metaKey", "shiftKey"])(
    "with %s it stays the browser's own (a new tab or window)",
    (key) => {
      expect(tap(["/more"], { [key]: true })).toEqual([])
    }
  )
})
