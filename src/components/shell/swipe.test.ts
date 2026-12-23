import { describe, expect, test } from "vite-plus/test"
import { slideScreen } from "./slide.ts"
import { lands, lasts, resist, swipeTabs } from "./swipe.ts"

const WIDTH = 400

test("past half way or with a flick the next page lands, else this one", () => {
  // Slowly: half way decides. The next page is to the right: 1.
  expect(lands(-201, 0, WIDTH)).toBe(1)
  expect(lands(201, 0, WIDTH)).toBe(-1)
  expect(lands(-199, 0, WIDTH)).toBe(0)
  expect(lands(0, 0, WIDTH)).toBe(0)
  // A flick, as short as it is; a twitch is none.
  expect(lands(-30, -0.5, WIDTH)).toBe(1)
  expect(lands(30, 0.5, WIDTH)).toBe(-1)
  expect(lands(-5, -0.5, WIDTH)).toBe(0)
  // Flicked back: this page stays, however far it was.
  expect(lands(-300, 0.5, WIDTH)).toBe(0)
  expect(lands(300, -0.5, WIDTH)).toBe(0)
})

test("where there is no next page, it gives less and less", () => {
  expect(resist(0, WIDTH)).toBe(0)
  const steps = [10, 60, 200, 400].map((px) => resist(px, WIDTH) / px)
  expect(steps).toEqual([...steps].sort((a, b) => b - a))
  expect(resist(200, WIDTH)).toBeLessThan(100)
  expect(resist(-200, WIDTH)).toBe(-resist(200, WIDTH))
})

test("the rest of the way starts at the finger's own speed", () => {
  expect(lasts(200, 0)).toBe(300)
  expect(lasts(200, 0.1)).toBe(300)
  expect(lasts(200, 2.25)).toBe(200)
  expect(lasts(200, -2.25)).toBe(200)
  expect(lasts(200, 30)).toBe(150)
})

type Finger = { clientX: number; clientY: number }

/** The app on a phone 400px wide, a tab open and a finger over it. */
function app(at = "/leads", { narrow = true, reduced = false } = {}) {
  const log: string[] = []
  const running: { end: () => Promise<void>; cancelled: boolean }[] = []
  /** Something that moves; `now` is where an animation has it. */
  const part = () => {
    const style: Record<string, string> = {}
    return {
      style: Object.assign(style, {
        setProperty: (name: string, value: string) => (style[name] = value),
        removeProperty: (name: string) => delete style[name],
      }),
      now: "none",
      animate(
        { translate }: { translate: string[] },
        { duration }: { duration: number }
      ) {
        log.push(`${translate.join(" > ")} in ${Math.round(duration)}`)
        let done = () => {}
        const finished = new Promise<void>((resolve) => (done = resolve))
        const animation = {
          finished,
          cancelled: false,
          finish: () => done(),
          cancel: () => (animation.cancelled = true),
          end: () => {
            done()
            return new Promise<void>((next) => setTimeout(next))
          },
        }
        running.push(animation)
        return animation
      },
    }
  }
  const main = part()
  const lens = part()
  const frame = Object.assign(new EventTarget(), {
    querySelector: (selector: string) => (selector === "main" ? main : lens),
  })
  const layer = Object.assign(part(), { parentElement: frame, hidden: true })
  const page = {
    innerWidth: WIDTH,
    location: { pathname: at },
    history: { state: null },
    getSelection: () => ({ type: "None" }),
    getComputedStyle: (el: typeof main) => ({ translate: el.now }),
    matchMedia: (query: string) => ({
      matches: query.includes("reduced-motion") ? reduced : narrow,
    }),
  }
  let beside = "none"
  let arrive = () => {}
  const stop = swipeTabs(
    layer as unknown as HTMLElement,
    {
      show: (tab) => {
        beside = tab?.name ?? "none"
        layer.hidden = !tab
      },
      open: (tab) => {
        log.push(`opens ${tab.name}`)
        return new Promise((done) => {
          arrive = () => {
            page.location.pathname = tab.to
            // Its <main> comes onto the page (screen.tsx).
            slideScreen({} as HTMLElement, page as unknown as typeof window)
            log.push(layer.hidden ? "in one go" : "seen twice")
            done()
          }
        })
      },
    },
    page as unknown as typeof window
  )
  let clock = 0
  const target = new EventTarget()
  const send = (type: string, touches: Finger[]) => {
    const event = Object.assign(new Event(type), { touches })
    Object.defineProperty(event, "timeStamp", { value: clock })
    if (type !== "touchstart") return target.dispatchEvent(event)
    Object.defineProperty(event, "target", { value: target })
    return frame.dispatchEvent(event)
  }
  const spot = (x: number, y = 0) => ({ clientX: 200 + x, clientY: 200 + y })
  const wait = () => new Promise<void>((next) => setTimeout(next))
  return {
    layer,
    main,
    page,
    log,
    running,
    stop,
    wait,
    down: () => send("touchstart", [spot(0)]),
    second: () => send("touchstart", [spot(0), spot(50)]),
    /** To `x`, and `ms` later than the last time. */
    move: (x: number, y = 0, ms = 200) => {
      clock += ms
      send("touchmove", [spot(x, y)])
    },
    up: (type = "touchend", ms = 200) => {
      clock += ms
      send(type, [])
    },
    /** What moved has come to its place. */
    settle: () => Promise.all(running.map(({ end }) => end())),
    land: async () => {
      arrive()
      await wait()
    },
    now: () => ({
      main: main.style["translate"],
      beside: `${beside} ${layer.style["translate"]}`,
      lens: lens.style["--at"],
    }),
  }
}
const REST = { main: undefined, beside: "none undefined", lens: undefined }

describe("swipeTabs", () => {
  test("the page follows the finger, with the next one beside it", () => {
    const { down, move, now } = app()
    down()
    move(-20, 5)
    // From where it was taken: no jump.
    expect(now()).toEqual({
      main: "-1px",
      beside: "Approve 399px",
      lens: "1.0025",
    })
    move(-119)
    expect(now()).toEqual({
      main: "-100px",
      beside: "Approve 300px",
      lens: "1.25",
    })
    // Turned around, past where it began: the one before.
    move(81)
    expect(now()).toEqual({
      main: "100px",
      beside: "Today -300px",
      lens: "0.75",
    })
  })

  test("let go past half way: the next tab opens, as by a tap", async () => {
    const { down, move, up, now, log, settle, land, main } = app()
    down()
    move(-20)
    move(-229)
    up()
    expect(log).toEqual(["-210px > -400px in 300", "190px > 0px in 300"])
    expect(now().lens).toBe("2")
    await settle()
    expect(log.slice(2)).toEqual(["opens Approve"])
    // Until its screen is there, the one beside stands in for it.
    expect(now().beside).toMatch(/^Approve/)
    await land()
    expect(log.slice(3)).toEqual(["in one go"])
    expect(now()).toEqual(REST)
    expect(main.style["willChange"]).toBeUndefined()
  })

  test("a short flick is enough, and goes on as fast as the finger", async () => {
    const { down, move, up, log, settle } = app()
    down()
    move(20, 0, 16)
    move(60, 0, 16)
    move(100, 0, 16)
    up("touchend", 5)
    expect(log).toEqual(["81px > 400px in 287", "-319px > 0px in 287"])
    await settle()
    expect(log.at(-1)).toBe("opens Today")
  })

  test("too short, or taken by the phone: everything goes back", async () => {
    for (const [x, how] of [
      [-150, "touchend"],
      [-350, "touchcancel"],
    ] as const) {
      const { down, move, up, now, log, settle } = app()
      down()
      move(-20)
      move(x)
      up(how)
      expect(log[0]).toBe(`${x + 19}px > 0px in 300`)
      expect(now().lens).toBe("1")
      await settle()
      expect(now()).toEqual(REST)
      expect(log).toHaveLength(2)
    }
  })

  test("before the first and after the last tab it resists, and stays", async () => {
    for (const [tab, x, lens] of [
      ["/", 300, "0"],
      ["/deals", -300, "4"],
    ] as const) {
      const { down, move, up, now, log, settle } = app(tab)
      down()
      move(x / 10)
      move(x)
      expect(now()).toMatchObject({ beside: expect.stringMatching(/^none/) })
      expect(now().lens).toBe(lens)
      expect(Math.abs(parseFloat(now().main ?? ""))).toBeLessThan(120)
      up()
      await settle()
      expect(log.some((line) => line.startsWith("opens"))).toBe(false)
      expect(now()).toEqual(REST)
    }
  })

  test("up and down, on a deeper page or a wide one, with text selected: not ours", () => {
    const upDown = app()
    upDown.down()
    upDown.move(10, 11)
    // The first move decided: sideways after that is still a scroll.
    upDown.move(-200, 11)
    const deeper = app("/more")
    const wide = app("/leads", { narrow: false })
    const selecting = app()
    selecting.page.getSelection = () => ({ type: "Range" })
    for (const one of [deeper, wide, selecting]) {
      one.down()
      one.move(-200)
    }
    for (const one of [upDown, deeper, wide, selecting]) {
      one.up()
      expect(one.now()).toEqual(REST)
      expect(one.log).toEqual([])
    }
  })

  test("a second finger calls it off", async () => {
    const { down, move, second, up, now, log, settle } = app()
    down()
    move(-20)
    move(-300)
    second()
    expect(log[0]).toBe("-281px > 0px in 300")
    move(-350)
    up()
    await settle()
    expect(now()).toEqual(REST)
    expect(log).toHaveLength(2)
  })

  test("caught on its way back, it goes on from there", async () => {
    const { down, move, up, now, main, running, log, wait } = app()
    down()
    move(-20)
    move(-150)
    up()
    main.now = "-60px"
    // A touch alone doesn't stop it, nor end it.
    down()
    await wait()
    move(-20)
    expect(now().main).toBe("-60px")
    expect(running.every(({ cancelled }) => cancelled)).toBe(true)
    move(-170)
    expect(now()).toMatchObject({ main: "-210px", beside: "Approve 190px" })
    up()
    expect(log.at(-1)).toBe("190px > 0px in 300")
  })

  test("a quick second swipe goes on from the new tab", async () => {
    const { down, move, up, now, log, wait, land } = app()
    down()
    move(-20)
    move(-229)
    up()
    // Before the first has come to its place: it is there at once.
    down()
    await wait()
    expect(log.at(-1)).toBe("opens Approve")
    // The finger waits for the screen, and takes hold of it there.
    move(-20)
    expect(now().beside).toMatch(/^Approve/)
    await land()
    move(-30)
    move(-130)
    expect(now()).toMatchObject({ main: "-101px", beside: "Inbox 299px" })
  })

  test("with reduced motion it follows the finger, and is there at once", () => {
    const { down, move, up, log } = app("/leads", { reduced: true })
    down()
    move(-20)
    move(-229)
    up()
    expect(log).toEqual(["-210px > -400px in 0", "190px > 0px in 0"])
  })

  test("stopped, it leaves everything in its place", () => {
    const { down, move, up, stop, now, log } = app()
    down()
    move(-20)
    move(-229)
    stop?.()
    expect(now()).toEqual(REST)
    move(-300)
    up()
    down()
    move(-20)
    expect(now()).toEqual(REST)
    expect(log).toEqual([])
  })
})
