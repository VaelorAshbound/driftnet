import { describe, expect, test } from "vite-plus/test"
import { pulled, pullToRefresh } from "./pull.ts"

test("it starts with the finger, then gives, and is there after 128px", () => {
  expect(pulled(0)).toBe(0)
  expect(pulled(-50)).toBe(0)
  expect(pulled(128)).toBe(1)
  const steps = [10, 60, 128, 300, 900].map((px) => pulled(px) / px)
  expect(steps).toEqual([...steps].sort((a, b) => b - a))
  expect(pulled(100_000)).toBeLessThan(2.5)
})

type Finger = { clientX: number; clientY: number }

/** Says what it listens to. */
class Target extends EventTarget {
  heard: string[] = []
  override addEventListener(
    ...[type, ...rest]: Parameters<EventTarget["addEventListener"]>
  ) {
    this.heard = [...this.heard.filter((other) => other !== type), type]
    super.addEventListener(type, ...rest)
  }
  override removeEventListener(
    ...[type, ...rest]: Parameters<EventTarget["removeEventListener"]>
  ) {
    this.heard = this.heard.filter((other) => other !== type)
    super.removeEventListener(type, ...rest)
  }
}

/** A frame with the circle and a list in it, on a page at its top. */
function app() {
  const attributes = new Map<string, string>()
  const style = new Map<string, string>()
  const frame = new Target()
  let presses = 0
  const circle = {
    parentElement: frame,
    ariaDisabled: null as string | null,
    style: {
      setProperty: (name: string, value: string) => style.set(name, value),
      removeProperty: (name: string) => style.delete(name),
    },
    hasAttribute: (name: string) => attributes.has(name),
    setAttribute: (name: string, value: string) => attributes.set(name, value),
    removeAttribute: (name: string) => attributes.delete(name),
    toggleAttribute: (name: string, on: boolean) =>
      on ? attributes.set(name, "") : attributes.delete(name),
    click: () => (presses += 1),
  }
  const list = { scrollTop: 0, parentElement: frame }
  const target = Object.assign(new EventTarget(), {
    scrollTop: 0,
    parentElement: list,
  })
  const page = Object.assign(new Target(), {
    scrollY: 0,
    visualViewport: undefined as { pageTop: number } | undefined,
    getSelection: () => ({ type: "None" }),
  })
  const stop = pullToRefresh(
    circle as unknown as HTMLElement,
    page as unknown as typeof window
  )
  /** To the frame, as from the target; says whether the browser may scroll. */
  const send = (type: string, touches: Finger[], cancelable = true) => {
    const event = Object.assign(new Event(type, { cancelable }), { touches })
    Object.defineProperty(event, "target", { value: target })
    frame.dispatchEvent(event)
    return event.defaultPrevented ? "ours" : "the browser's"
  }
  const at = (x: number, y: number) => ({ clientX: x, clientY: y })
  return {
    circle,
    frame,
    list,
    page,
    stop,
    send,
    down: () => send("touchstart", [at(200, 200)]),
    move: (x: number, y: number) => send("touchmove", [at(200 + x, 200 + y)]),
    end: (type = "touchend") => target.dispatchEvent(new Event(type)),
    scrollTo: (y: number) => {
      page.scrollY = y
      page.dispatchEvent(new Event("scroll"))
    },
    second: () => send("touchstart", [at(200, 300), at(100, 300)]),
    now: () => ({
      pulled: Number(style.get("--pulled") ?? 0),
      is: [...attributes.keys()],
      presses,
    }),
  }
}
const AWAY = { pulled: 0, is: ["data-ready"], presses: 0 }

describe("pullToRefresh", () => {
  test("far enough and let go: pressed, once", () => {
    const { down, move, end, now } = app()
    down()
    expect(move(5, 60)).toBe("ours")
    expect(now()).toMatchObject({ is: ["data-ready", "data-pulling"] })
    expect(move(5, 128)).toBe("ours")
    expect(now()).toEqual({
      pulled: 1,
      is: ["data-ready", "data-pulling", "data-armed"],
      presses: 0,
    })
    end()
    expect(now()).toEqual({ ...AWAY, presses: 1 })
    end()
    expect(now().presses).toBe(1)
  })

  test("too short, pulled back, or taken by the phone: nothing", () => {
    for (const [way, how] of [
      [[100], "touchend"],
      [[200, 100], "touchend"],
      [[200, -30], "touchend"],
      [[200], "touchcancel"],
    ] as const) {
      const { down, move, end, now } = app()
      down()
      expect(way.map((y) => move(0, y))).toEqual(way.map(() => "ours"))
      end(how)
      expect(now()).toEqual(AWAY)
    }
  })

  test("a second finger calls it off", () => {
    const { down, move, second, end, now } = app()
    down()
    move(0, 200)
    second()
    expect(now()).toEqual(AWAY)
    expect(move(0, 220)).toBe("the browser's")
    end()
    expect(now()).toEqual(AWAY)
  })

  test("the first move decides: up or sideways stays the browser's", () => {
    for (const [x, y] of [
      [0, -20],
      [30, 20],
      [-30, 30],
    ] as const) {
      const { down, move, now } = app()
      down()
      expect([move(x, y), move(0, 200)]).toEqual([
        "the browser's",
        "the browser's",
      ])
      expect(now()).toEqual(AWAY)
    }
  })

  test("only from the very top: of the page, of a zoomed view, of a list", () => {
    const further = app()
    further.scrollTo(300)
    const zoomed = app()
    zoomed.page.visualViewport = { pageTop: 40 }
    const inList = app()
    inList.list.scrollTop = 10
    for (const { down, move, now } of [further, zoomed, inList]) {
      down()
      expect(move(0, 200)).toBe("the browser's")
      expect(now()).toEqual(AWAY)
    }
    further.scrollTo(0)
    further.down()
    expect(further.move(0, 200)).toBe("ours")
  })

  test("not while text is being selected, a scroll is under way, or it works", () => {
    const selecting = app()
    selecting.page.getSelection = () => ({ type: "Range" })
    const working = app()
    working.circle.ariaDisabled = "true"
    for (const { down, move } of [selecting, working]) {
      down()
      expect(move(0, 200)).toBe("the browser's")
    }
    const scrolling = app()
    scrolling.down()
    scrolling.send("touchmove", [{ clientX: 200, clientY: 400 }], false)
    expect(scrolling.now()).toEqual(AWAY)
  })

  test("what can hold up a scroll is there only at the top", () => {
    const { frame, scrollTo } = app()
    expect(frame.heard).toEqual(["touchstart", "touchmove"])
    scrollTo(1)
    expect(frame.heard).toEqual(["touchstart"])
    scrollTo(0)
    expect(frame.heard).toEqual(["touchstart", "touchmove"])
  })

  test("gone while the finger is down: nothing is pressed, nothing is left", () => {
    const { down, move, end, stop, now, frame, page } = app()
    down()
    move(0, 200)
    stop?.()
    end()
    expect(now()).toEqual(AWAY)
    expect([frame.heard, page.heard]).toEqual([[], []])
  })

  test("gone, it hears nothing; without a button there is nothing to do", () => {
    const { down, move, stop, scrollTo } = app()
    stop?.()
    scrollTo(0)
    down()
    expect(move(0, 200)).toBe("the browser's")
    expect(pullToRefresh(null, {} as typeof window)).toBeUndefined()
  })
})
