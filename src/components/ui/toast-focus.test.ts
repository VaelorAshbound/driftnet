import { describe, expect, test } from "vite-plus/test"
import { afterEach, vi } from "vite-plus/test"
import {
  type Focusable,
  giveBackFocus,
  makeRoom,
  onNearEdge,
  onScreen,
  watchFocus,
} from "./toast-focus.ts"

// DN-13 T9: each rule of toast-focus.ts on a stand-in page. The same rules
// with real keys and a real Base UI toast: toast.browser.test.tsx.

class FakePage extends EventTarget {
  innerHeight = 869
  styles = new Map<string, string>()
  main = this.control()
  modals: Element[] = []
  document = {
    activeElement: null as Element | null,
    documentElement: {
      style: {
        setProperty: (name: string, value: string) =>
          this.styles.set(name, value),
        removeProperty: (name: string) => this.styles.delete(name),
      },
    },
    querySelector: (): Element | null => this.main.el,
    querySelectorAll: (): Element[] => this.modals,
  }

  /** A control: notes what is asked of it, and takes focus unless `gone`. */
  control({
    keyboard = true,
    pressed = false,
    closing = false,
    gone = false,
    top = 0,
    bottom = 48,
  } = {}) {
    const asked: unknown[] = []
    const el = {
      matches: (is: string) => (is === ":active" ? pressed : keyboard),
      closest: () => (closing ? {} : null),
      focus: (options?: FocusOptions) => {
        asked.push(["focus", options])
        if (!gone) this.document.activeElement = el
      },
      getBoundingClientRect: () => ({ top, bottom }),
      scrollIntoView: (options: unknown) => asked.push(["scroll", options]),
    } as unknown as Focusable
    return { el, asked }
  }

  get window() {
    return this as unknown as Window
  }
}

/** The toasts' viewport, holding `inside` and a front toast. */
function toastsHolding(page: FakePage, ...inside: Element[]) {
  const front = page.control()
  const el = Object.assign(new EventTarget(), {
    contains: (node: Node | null) => inside.some((held) => held === node),
    querySelector: () => front.el,
  }) as unknown as HTMLElement
  return { ref: { current: el }, el, front }
}

/** A key press: notes whether it was kept from everyone else. */
function key(name: string, held = {}) {
  const event = new Event("keydown", { cancelable: true })
  const press = { key: name, stopped: false, ...held }
  return Object.assign(event, press, {
    stopPropagation(this: typeof press) {
      this.stopped = true
    },
  })
}

describe("onScreen", () => {
  test("which are closing, and how high the resting ones are", () => {
    const toasts = [
      { id: "5", height: 0, transitionStatus: "ending" as const },
      { id: "4", height: 104 },
      { id: "3", height: 76 },
      { id: "2", height: 0, transitionStatus: "ending" as const },
      { id: "1", height: 76, limited: true },
    ]
    expect(onScreen(toasts)).toEqual({
      some: true,
      closing: "5,2",
      stack: "calc(104px + 1 * 0.75rem)",
    })
  })

  test("nothing, or a toast not measured yet: no height", () => {
    expect([onScreen([]), onScreen([{ id: "1" }])]).toEqual([
      { some: false, closing: "", stack: undefined },
      { some: true, closing: "", stack: undefined },
    ])
  })
})

describe("watchFocus, while there are toasts", () => {
  const page = new FakePage()
  const outside = page.control().el
  const undo = page.control().el

  test.each([
    ["from the page: kept", outside, outside],
    ["from another toast: not a place to go back to", undo, null],
    ["from nowhere", null, null],
    ["from something that can't take focus", {}, null],
  ])("focus enters %s", (_, relatedTarget, kept) => {
    const { ref, el } = toastsHolding(page, undo)
    const cameFrom: { current: Focusable | null } = { current: null }
    const enter = () =>
      el.dispatchEvent(Object.assign(new Event("focusin"), { relatedTarget }))
    const stop = watchFocus(true, page.window, ref, cameFrom)
    enter()
    expect(cameFrom.current).toBe(kept)
    stop?.()
    expect(cameFrom.current).toBeNull()
    enter()
    expect(cameFrom.current).toBeNull()
  })

  test("no toasts, or no viewport yet (the portal waits): nothing to do", () => {
    const back = page.control()
    const cameFrom = { current: back.el }
    const { ref } = toastsHolding(page)
    expect([
      watchFocus(false, page.window, ref, cameFrom),
      watchFocus(true, page.window, { current: null }, cameFrom),
    ]).toEqual([undefined, undefined])
    expect(back.asked).toEqual([])
  })
})

describe("giveBackFocus, as a toast closes", () => {
  test.each([
    ["keyboard: back, scrolled into view", { keyboard: true }, false],
    ["a tap: back, and the page stays put", { keyboard: false }, true],
  ])("%s", (_, how, preventScroll) => {
    const page = new FakePage()
    const back = page.control()
    page.document.activeElement = page.control({ closing: true, ...how }).el
    const cameFrom = { current: back.el as Focusable | null }
    giveBackFocus(page.window, cameFrom)
    expect(back.asked).toEqual([["focus", { preventScroll }]])
    expect(cameFrom.current).toBeNull()
    expect(page.main.asked).toEqual([])
  })

  test("focus is elsewhere already: left alone", () => {
    const page = new FakePage()
    const back = page.control()
    page.document.activeElement = page.control().el
    giveBackFocus(page.window, { current: back.el })
    giveBackFocus(page.window, { current: null })
    expect(back.asked).toEqual([])
    expect(page.main.asked).toEqual([])
  })

  // The app has just opened, the toast came, and you closed it (the audit
  // before the shell's first deploy, WCAG 2.4.3).
  test("it came from nowhere: the page's main, not the end of the page", () => {
    const page = new FakePage()
    page.document.activeElement = page.control({ closing: true }).el
    page.document.querySelector = () => page.main.el
    giveBackFocus(page.window, { current: null })
    expect(page.document.activeElement).toBe(page.main.el)
  })

  test("that place is gone: the page's main, if it has one", () => {
    const page = new FakePage()
    const back = page.control({ gone: true })
    const undo = page.control({ closing: true }).el
    page.document.activeElement = undo
    page.document.querySelector = () => null
    giveBackFocus(page.window, { current: back.el })
    expect(page.document.activeElement).toBe(undo)
    page.document.querySelector = () => page.main.el
    giveBackFocus(page.window, { current: back.el })
    expect([page.document.activeElement, page.main.el.tabIndex]).toEqual([
      page.main.el,
      -1,
    ])
  })
})

describe("giveBackFocus, that place is gone and a sheet is open", () => {
  test("the sheet on top, not the page behind it", () => {
    const page = new FakePage()
    const [under, top] = [page.control(), page.control()]
    page.modals = [under.el, top.el]
    page.document.activeElement = page.control({ closing: true }).el
    giveBackFocus(page.window, { current: page.control({ gone: true }).el })
    expect(page.document.activeElement).toBe(top.el)
    expect([page.main.asked, under.asked]).toEqual([[], []])
  })
})

// A closing sheet gives focus back without scrolling (Base UI), and the
// toasts have just come down over that place.
describe("watchFocus, focus moves on the page", () => {
  const nearest = ["scroll", { block: "nearest" }]
  test.each([
    ["the keyboard's scrolls clear", {}, [nearest]],
    ["by a tap: stays", { keyboard: false }, []],
    ["a field under the mouse: stays", { pressed: true }, []],
    ["off the screen: stays there", { top: 900, bottom: 948 }, []],
  ])("%s", (_, how, asked) => {
    const page = new FakePage()
    const { ref } = toastsHolding(page)
    const button = page.control(how)
    const enter = () => {
      const event = new Event("focusin")
      Object.defineProperty(event, "target", { value: button.el })
      page.dispatchEvent(event)
    }
    const stop = watchFocus(true, page.window, ref, { current: null })
    enter()
    expect(button.asked).toEqual(asked)
    stop?.()
    enter()
    expect(button.asked).toEqual(asked)
  })
})

describe("watchFocus, F6", () => {
  const page = new FakePage()

  test("F6 goes to the front toast and to nobody else; other keys pass", () => {
    const { ref, front } = toastsHolding(page)
    const stop = watchFocus(true, page.window, ref, { current: null })
    const [f6, tab, ctrlF6] = [
      key("F6"),
      key("Tab"),
      key("F6", { ctrlKey: true }),
    ]
    for (const press of [f6, tab, ctrlF6]) page.dispatchEvent(press)
    stop?.()
    page.dispatchEvent(key("F6"))
    expect({
      asked: front.asked,
      f6: [f6.defaultPrevented, f6.stopped],
      tab: [tab.defaultPrevented, tab.stopped],
      // The browser's own, kept from Base UI.
      ctrlF6: [ctrlF6.defaultPrevented, ctrlF6.stopped],
    }).toEqual({
      asked: [["focus", undefined]],
      f6: [true, true],
      tab: [false, false],
      ctrlF6: [false, true],
    })
  })
})

describe("makeRoom, as toasts arrive", () => {
  const nearest = ["scroll", { block: "nearest" }]
  test.each([
    ["the keyboard's control scrolls clear", {}, [nearest]],
    ["a tapped control stays", { keyboard: false }, []],
    ["above the screen: stays there", { top: -90, bottom: -42 }, []],
    ["below the screen: stays there", { top: 900, bottom: 948 }, []],
  ])("%s", (_, at, asked) => {
    const page = new FakePage()
    const button = page.control(at)
    page.document.activeElement = button.el
    const stop = makeRoom("76px", page.window)
    const room = page.styles.get("--toast-stack")
    stop?.()
    expect(button.asked).toEqual(asked)
    expect([room, page.styles.size]).toEqual(["76px", 0])
  })

  test("no toasts: the page keeps its own room", () => {
    const page = new FakePage()
    expect([makeRoom(undefined, page.window), page.styles.size]).toEqual([
      undefined,
      0,
    ])
  })
})

describe("onNearEdge, as a finger lands", () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  test.each([
    ["1", "down"],
    [" -1", "up"],
  ])("--side %s: swiped %s", (side, edge) => {
    vi.stubGlobal("getComputedStyle", () => ({ getPropertyValue: () => side }))
    const edges: string[] = []
    const toast = new FakePage().control().el
    onNearEdge((to) => edges.push(to))({ currentTarget: toast })
    expect(edges).toEqual([edge])
  })
})
