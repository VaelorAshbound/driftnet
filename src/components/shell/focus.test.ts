import { describe, expect, test } from "vite-plus/test"
import { focusOnNavigation, skipToContent } from "./focus.ts"

type Rendered = { fromLocation?: object; pathChanged: boolean }

/** A page with these elements, and the router's "a page has rendered". */
function setup(elements: Record<string, string>) {
  const focused: string[] = []
  let listener: (event: Rendered) => void = () => {}
  let subscribed = ""
  const stop = focusOnNavigation(
    {
      subscribe: (type, fn) => {
        subscribed = type
        listener = fn
        return () => {
          listener = () => {}
        }
      },
    },
    {
      querySelector: (selector: string) =>
        elements[selector]
          ? {
              focus: (options?: FocusOptions) =>
                focused.push(
                  `${elements[selector]} ${JSON.stringify(options)}`
                ),
            }
          : null,
    }
  )
  return { focused, stop, subscribed, rendered: (e: Rendered) => listener(e) }
}

const NAVIGATED = { fromLocation: {}, pathChanged: true }
// The router has already put the page's scroll where it belongs.
const KEEPS_SCROLL = '{"preventScroll":true}'

describe("focusOnNavigation", () => {
  test("a new screen gets focus, once it is on the page", () => {
    const page = setup({ main: "main" })
    expect(page.subscribed).toBe("onRendered")
    page.rendered(NAVIGATED)
    expect(page.focused).toEqual([`main ${KEEPS_SCROLL}`])
  })

  test("a screen that names itself in the top bar: its name", () => {
    const page = setup({ main: "main", "[data-screen-name]": "h1" })
    page.rendered(NAVIGATED)
    expect(page.focused).toEqual([`h1 ${KEEPS_SCROLL}`])
  })

  test("never on the first load, nor when only the search or hash changes", () => {
    const page = setup({ main: "main" })
    page.rendered({ pathChanged: true })
    page.rendered({ fromLocation: {}, pathChanged: false })
    expect(page.focused).toEqual([])
  })

  test("a page with neither changes nothing, and it can be stopped", () => {
    const empty = setup({})
    empty.rendered(NAVIGATED)
    expect(empty.focused).toEqual([])
    const page = setup({ main: "main" })
    page.stop()
    page.rendered(NAVIGATED)
    expect(page.focused).toEqual([])
  })
})

describe("skipToContent", () => {
  test("focus goes to the screen, with no #main entry in the history", () => {
    const steps: string[] = []
    skipToContent(
      { preventDefault: () => steps.push("no hash") },
      {
        querySelector: (selector: string) => ({
          focus: () => steps.push(`focus ${selector}`),
        }),
      }
    )
    expect(steps).toEqual(["no hash", "focus main"])
  })
})
