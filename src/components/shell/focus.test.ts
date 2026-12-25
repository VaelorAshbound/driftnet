import { describe, expect, test } from "vite-plus/test"
import { focusOnNavigation, skipToContent } from "./focus.ts"

type Place = { href: string; state: { __TSR_index: number } }
type Rendered = {
  fromLocation?: Place
  toLocation: Place
  pathChanged: boolean
}

/** A page with these elements, and the router's "a page has rendered". */
function setup(elements: Record<string, string>, hidden = "") {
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
              checkVisibility: () => selector !== hidden,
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

/** Some place in the history. */
const at = (index: number, href = "/"): Place => ({
  href,
  state: { __TSR_index: index },
})
const NAVIGATED = { fromLocation: at(0), toLocation: at(1), pathChanged: true }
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
    page.rendered({ toLocation: at(0), pathChanged: true })
    page.rendered({ ...NAVIGATED, pathChanged: false })
    expect(page.focused).toEqual([])
  })

  // DN-40: the next Tab started at the top of the list again.
  test("back: the link to the page you left, if it is still there", () => {
    const link = 'main a[href="/more/jobs?show=failed"]'
    const page = setup({ main: "main", [link]: "Jobs" })
    const jobs = "/more/jobs?show=failed"
    page.rendered({
      fromLocation: at(4, jobs),
      toLocation: at(3, "/more"),
      pathChanged: true,
    })
    page.rendered({
      fromLocation: at(4, "/more/costs"),
      toLocation: at(3, "/more"),
      pathChanged: true,
    })
    // Forward, there is a link to it as well.
    page.rendered({
      fromLocation: at(3, jobs),
      toLocation: at(4, "/more"),
      pathChanged: true,
    })
    expect(page.focused).toEqual([
      `Jobs ${KEEPS_SCROLL}`,
      `main ${KEEPS_SCROLL}`,
      `main ${KEEPS_SCROLL}`,
    ])
  })

  test("back: a link that isn't shown can't take it, so the screen does", () => {
    const link = 'main a[href="/more"]'
    const page = setup({ main: "main", [link]: "More" }, link)
    page.rendered({
      fromLocation: at(1, "/more"),
      toLocation: at(0),
      pathChanged: true,
    })
    expect(page.focused).toEqual([`main ${KEEPS_SCROLL}`])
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
