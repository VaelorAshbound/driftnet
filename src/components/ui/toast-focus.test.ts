import { describe, expect, test } from "vite-plus/test"
import { type Focusable, keepInView, tendFocus } from "./toast-focus.ts"

// DN-13 T9: each rule of toast-focus.ts on a stand-in page. The same rules
// with real keys and a real Base UI toast: toast.browser.test.tsx.

/** A control: notes what is asked of it. */
function control({ keyboard = true, top = 0, bottom = 48 } = {}) {
  const asked: unknown[] = []
  const el = {
    matches: () => keyboard,
    focus: (options?: FocusOptions) => asked.push(["focus", options]),
    getBoundingClientRect: () => ({ top, bottom }),
    scrollIntoView: (options: unknown) => asked.push(["scroll", options]),
  } as unknown as Focusable
  return { el, asked }
}

class FakePage extends EventTarget {
  innerHeight = 869
  constructor(public document: { activeElement: Element | null }) {
    super()
  }
}

function pageOn(activeElement: Element | null) {
  return new FakePage({ activeElement }) as FakePage & Window
}

/** The toasts' viewport, holding `inside` and a front toast. */
function toastsHolding(...inside: Element[]) {
  const front = control()
  const el = Object.assign(new EventTarget(), {
    contains: (node: Node | null) => inside.some((held) => held === node),
    querySelector: () => front.el,
  }) as unknown as HTMLElement
  return { ref: { current: el }, el, front }
}

/** A key press: notes whether it was kept from everyone else. */
function key(name: string) {
  const event = new Event("keydown", { cancelable: true })
  const press = { key: name, stopped: false }
  return Object.assign(event, press, {
    stopPropagation(this: typeof press) {
      this.stopped = true
    },
  })
}

describe("tendFocus, focus enters the toasts", () => {
  const outside = control().el
  const undo = control().el

  test.each([
    ["from the page: kept", outside, outside],
    ["from another toast: not a place to go back to", undo, null],
    ["from nowhere", null, null],
    ["from something that can't take focus", {}, null],
  ])("%s", (_, relatedTarget, kept) => {
    const { ref, el } = toastsHolding(undo)
    const cameFrom: { current: Focusable | null } = { current: null }
    const enter = () =>
      el.dispatchEvent(Object.assign(new Event("focusin"), { relatedTarget }))
    const stop = tendFocus(true, pageOn(null), ref, cameFrom)
    enter()
    expect(cameFrom.current).toBe(kept)
    stop?.()
    cameFrom.current = null
    enter()
    expect(cameFrom.current).toBeNull()
  })

  test("no viewport yet (the portal waits): nothing to do", () => {
    const back = control()
    const cameFrom = { current: back.el }
    tendFocus(false, pageOn(undo), { current: null }, cameFrom)
    expect(back.asked).toEqual([])
  })
})

describe("tendFocus, the last toast closed", () => {
  test.each([
    ["keyboard: back, scrolled into view", true, false],
    ["a tap: back, and the page stays where it is", false, true],
  ])("%s", (_, keyboard, preventScroll) => {
    const undo = control({ keyboard }).el
    const back = control()
    const cameFrom = { current: back.el as Focusable | null }
    tendFocus(false, pageOn(undo), toastsHolding(undo).ref, cameFrom)
    expect(back.asked).toEqual([["focus", { preventScroll }]])
    expect(cameFrom.current).toBeNull()
  })

  test("focus is elsewhere already: left alone", () => {
    const back = control()
    const row = control().el
    tendFocus(false, pageOn(row), toastsHolding().ref, { current: back.el })
    expect(back.asked).toEqual([])
  })
})

describe("tendFocus, toasts open", () => {
  test("F6 goes to the front toast and to nobody else; other keys pass", () => {
    const { ref, front } = toastsHolding()
    const page = pageOn(null)
    const stop = tendFocus(true, page, ref, { current: null })
    const f6 = key("F6")
    page.dispatchEvent(f6)
    const tab = key("Tab")
    page.dispatchEvent(tab)
    stop?.()
    page.dispatchEvent(key("F6"))
    expect({
      asked: front.asked,
      f6: [f6.defaultPrevented, f6.stopped],
      tab: [tab.defaultPrevented, tab.stopped],
    }).toEqual({
      asked: [["focus", undefined]],
      f6: [true, true],
      tab: [false, false],
    })
  })
})

describe("keepInView, as a toast arrives", () => {
  const nearest = ["scroll", { block: "nearest" }]
  test.each([
    ["the keyboard's control scrolls clear", "t1", {}, [nearest]],
    ["no toast", undefined, {}, []],
    ["a tapped control stays", "t1", { keyboard: false }, []],
    ["above the screen: stays there", "t1", { top: -90, bottom: -42 }, []],
    ["below the screen: stays there", "t1", { top: 900, bottom: 948 }, []],
  ])("%s", (_, front, at, asked) => {
    const button = control(at)
    keepInView(front, pageOn(button.el))
    expect(button.asked).toEqual(asked)
  })
})
