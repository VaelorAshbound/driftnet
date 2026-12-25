import { describe, expect, test } from "vite-plus/test"
import { followScroll } from "./follow-scroll.ts"

const BAR = 68
const NAME = { is: "the page's name" }
const ARROW = { is: "the arrow" }

/** A page scrolled to `y`, with a 68px bar: how it moves, and every height
 *  written to the track, whose end is where the bar stops following. */
function page(y = 0, reduced = false) {
  const writes: string[] = []
  const slides: unknown[] = []
  type Listener = (event: { target: unknown }) => void
  const heard = new Map<string, Listener>()
  const on = (type: string, listener: Listener) => heard.set(type, listener)
  const off = (type: string) => heard.delete(type)
  const bar = {
    offsetHeight: BAR,
    querySelector: () => NAME,
    hasFocus: false,
    matches: (selector: string) => selector === ":focus-within" && bar.hasFocus,
    animate: (frames: unknown) => slides.push(frames),
    addEventListener: on,
    removeEventListener: off,
  }
  const view = {
    scrollY: y,
    matchMedia: (query: string) => ({
      matches: reduced && query === "(prefers-reduced-motion: reduce)",
    }),
    scrollTo: ({ top = 0 }: ScrollToOptions) => {
      view.scrollY = top
    },
    addEventListener: on,
    removeEventListener: off,
    ResizeObserver: class {
      constructor(private readonly changed: () => void) {}
      observe() {
        heard.set("resize", this.changed)
      }
      disconnect() {
        heard.delete("resize")
      }
    },
  }
  const stop = followScroll(
    {
      querySelector: () => bar,
      style: {
        set height(value: string) {
          writes.push(value)
        },
      },
    },
    view
  )
  return {
    bar,
    view,
    writes,
    slides,
    heard,
    stop,
    scroll: (...places: number[]) => {
      for (const place of places) {
        view.scrollY = place
        heard.get("scroll")?.({ target: null })
      }
    },
    end: () => heard.get("scrollend")?.({ target: null }),
    focus: (target = ARROW) => heard.get("focusin")?.({ target }),
    /** The bar takes this height: 0 is hidden (the wide layout). */
    resize: (height: number) => {
      bar.offsetHeight = height
      heard.get("resize")?.({ target: null })
    },
  }
}

describe("followScroll", () => {
  test("one write when the direction changes, none in between", () => {
    const { writes, scroll } = page()
    // Down from the top: the bar already scrolls away with the page.
    scroll(10, 200, 400, 800, 1200)
    expect(writes).toEqual([])
    // Up: it waits just above the window's edge, and scrolls in with it.
    scroll(1190, 1150, 1000, 700)
    expect(writes).toEqual(["1200px"])
    // Down again: it was in full view at 700, so it leaves from there.
    scroll(710, 900, 1100)
    expect(writes).toEqual(["1200px", `${700 + BAR}px`])
  })

  test("turning around half way keeps the part that shows", () => {
    const { writes, scroll } = page()
    // 30px of scrolling took 30px of the bar away; back up, then down.
    scroll(30, 20, 40)
    expect(writes).toEqual([])
  })

  test("a page already scrolled when it opens shows the bar", () => {
    expect(page(900).writes).toEqual([`${900 + BAR}px`])
  })

  test("an elastic pull past the top is not a scroll", () => {
    const { writes, scroll } = page()
    scroll(-40, -10, 0)
    expect(writes).toEqual([])
  })

  test.each([
    { shows: "less than half", up: 20, to: 980, from: 20 },
    { shows: "more than half", up: 50, to: 950 + BAR, from: 50 - BAR },
  ])(
    "at the end of a scroll, $shows showing: it settles",
    ({ up, to, from }) => {
      const { writes, slides, scroll, end } = page()
      scroll(1000, 1000 - up)
      end()
      expect(writes).toEqual(["1000px", `${to}px`])
      expect(slides).toEqual([{ translate: [`0 ${from}px`, "0 0"] }])
    }
  )

  test.each([20, 60, BAR - 1])(
    "near the top, %ipx down: it stays off the content",
    (y) => {
      const { writes, slides, scroll, end } = page()
      scroll(y)
      end()
      expect([writes, slides]).toEqual([[], []])
    }
  )

  // Less than half of it shows at 60px, more at 40px.
  test.each([60, 40])(
    "scrolled back up to %ipx: it settles in its own place",
    (back) => {
      const { writes, slides, scroll, end } = page()
      scroll(90, back)
      end()
      expect(writes).toEqual(["90px", `${BAR}px`])
      expect(slides).toEqual([{ translate: ["0 22px", "0 0"] }])
    }
  )

  test("from its height on, it settles in view again", () => {
    const { writes, scroll, end } = page()
    scroll(1000, BAR - 20, BAR)
    end()
    expect(writes.at(-1)).toBe(`${BAR + BAR}px`)
  })

  test("larger text near the top leaves a focused arrow in view", () => {
    const { bar, writes, scroll, focus, resize } = page()
    scroll(40)
    bar.hasFocus = true
    focus()
    resize(100)
    expect(writes).toEqual([`${40 + BAR}px`, "140px"])
  })

  test("opened near the top, it is in its own place", () => {
    const { writes, slides, scroll, end } = page(30)
    scroll(60)
    end()
    expect(writes).toEqual([`${BAR}px`])
    expect(slides).toEqual([])
  })

  test("in full view or gone, the end of a scroll changes nothing", () => {
    const { writes, slides, scroll, end } = page()
    end()
    scroll(1000)
    end()
    expect([writes, slides]).toEqual([[], []])
    // Up far enough that the bar follows the window again.
    scroll(990, 400)
    end()
    expect([writes, slides]).toEqual([["1000px"], []])
  })

  test("focus in the bar brings it back, and the next scroll leaves it", () => {
    const { writes, slides, scroll, focus } = page()
    scroll(1000)
    focus()
    expect(writes).toEqual([`${1000 + BAR}px`])
    // At once: the browser scrolls to whatever it can't see yet.
    expect(slides).toEqual([])
    focus()
    // The browser reports a scroll that came before the focus only now.
    scroll(1000)
    expect(writes).toHaveLength(1)
  })

  test("the page stays where it was: the browser went to find the bar", () => {
    const { writes, view, scroll, focus } = page()
    scroll(1000)
    // The keyboard reached the arrow. The browser scrolls before it tells.
    view.scrollY = 500
    focus()
    expect(view.scrollY).toBe(1000)
    scroll(1000)
    expect(writes).toEqual([`${1000 + BAR}px`])
  })

  test("focus right after a jump (going back) shows it at the new place", () => {
    const { writes, view, scroll, focus } = page()
    // The router has set the scroll; the browser hasn't reported it yet.
    view.scrollY = 300
    focus()
    scroll(300, 320)
    expect(writes).toEqual([`${300 + BAR}px`])
  })

  test("the next page of the same kind opens where the router put it", () => {
    const { writes, view, scroll, focus } = page()
    scroll(1000)
    // From one job to another the bar stays; the router goes to the top,
    // then focuses the name.
    view.scrollY = 0
    focus(NAME)
    expect(view.scrollY).toBe(0)
    scroll(0, 30)
    expect(writes).toEqual([])
  })

  test("hidden, it writes nothing; shown again, it is in view", () => {
    const { writes, scroll, end, resize } = page()
    scroll(1000)
    resize(0)
    scroll(990, 980, 970)
    end()
    expect(writes).toEqual([])
    resize(BAR)
    expect(writes).toEqual([`${970 + BAR}px`])
  })

  test("larger text makes it taller: all of it leaves", () => {
    const { bar, writes, scroll, end } = page()
    bar.offsetHeight = 100
    // 80 of its 100px are gone, not all of it: up again, those 80 come back.
    scroll(1000, 920)
    end()
    expect(writes).toEqual(["1000px", "1020px"])
  })

  test("under reduced motion it settles at once", () => {
    const { writes, slides, scroll, end } = page(0, true)
    scroll(1000, 950)
    end()
    expect(writes).toHaveLength(2)
    expect(slides).toEqual([])
  })

  test("it stops listening when the screen goes", () => {
    const { heard, stop } = page()
    expect([...heard.keys()].toSorted()).toEqual([
      "focusin",
      "resize",
      "scroll",
      "scrollend",
    ])
    stop?.()
    expect(heard.size).toBe(0)
  })

  test("without a bar there is nothing to do", () => {
    const track = { querySelector: () => null, style: { height: "" } }
    expect(followScroll(track, page().view)).toBeUndefined()
  })
})
