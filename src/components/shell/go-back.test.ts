import { describe, expect, test } from "vite-plus/test"
import { goBack } from "./go-back.ts"

const PLAIN = { altKey: false, ctrlKey: false, metaKey: false, shiftKey: false }
const SITE = "https://app.example.com"

/** A tap on the arrow to /more, after these pages of the app. */
function tap(before: (string | null)[] | undefined, keys = {}) {
  const steps: string[] = []
  const entries = [...(before ?? []), "/more/jobs"].map((path, i) => ({
    url: path && SITE + path,
    key: `entry ${i}`,
  }))
  goBack(
    {
      ...PLAIN,
      ...keys,
      currentTarget: { href: `${SITE}/more` },
      preventDefault: () => steps.push("kept from the router"),
    },
    {
      navigation: before && {
        entries: () => entries,
        currentEntry: { index: before.length },
        traverseTo: (key) => {
          steps.push(key === `entry ${before.length - 1}` ? "back" : key)
          // Pressed twice, the browser gives up one of the two.
          return {
            committed: Promise.reject(new Error("aborted")),
            finished: Promise.reject(new Error("aborted")),
          }
        },
      },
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
    ["a page further up came before", ["/more", "/"]],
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
          entries: () => [{ url: `${SITE}/more`, key: "entry 0" }],
          currentEntry: null,
          traverseTo: (key) => {
            steps.push(key)
            return {}
          },
        },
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
