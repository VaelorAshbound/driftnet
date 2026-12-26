import { runInNewContext } from "node:vm"
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test"
import {
  dropTaps,
  earlyTapsScript,
  keepTaps,
  stopKeepingTaps,
  tapAgain,
  type TapHost,
} from "./early-taps.ts"

// DN-98: what is tapped while the server's drawing is there and our code
// isn't yet.
beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

const aButton = (isConnected = true) => ({
  isConnected,
  click: vi.fn<() => void>(),
})

/** A page that keeps its taps. `tap(null)`: beside every button. */
function aPage(keep = keepTaps) {
  const document = new EventTarget()
  const host = { document, setTimeout, clearTimeout } as unknown as TapHost
  keep(host)
  const tap = (button: object | null) => {
    const event = new Event("click")
    const target = { closest: () => button }
    Object.defineProperty(event, "target", { value: target })
    document.dispatchEvent(event)
  }
  return { host, tap }
}

const PAUSE_MS = 250

test("the buttons tapped are tapped again, in their order, each once", () => {
  const { host, tap } = aPage()
  const [first, second] = [aButton(), aButton()]
  const order: string[] = []
  first.click.mockImplementation(() => void order.push("first"))
  second.click.mockImplementation(() => void order.push("second"))
  for (const button of [first, null, second, first]) tap(button)
  vi.runAllTimers()
  stopKeepingTaps(host)
  tapAgain(host, PAUSE_MS)
  expect(order).toEqual(["first"])
  // The first one's row folds away meanwhile, and nothing else is heard.
  vi.advanceTimersByTime(PAUSE_MS - 1)
  expect(order).toEqual(["first"])
  vi.runAllTimers()
  expect(order).toEqual(["first", "second"])
  tapAgain(host, PAUSE_MS)
  vi.runAllTimers()
  expect(order).toHaveLength(2)
})

test("you left meanwhile: the rest isn't tapped", () => {
  const { host, tap } = aPage()
  const [first, second] = [aButton(), aButton()]
  for (const button of [first, second]) tap(button)
  vi.runAllTimers()
  const leave = tapAgain(host, PAUSE_MS)
  leave()
  vi.runAllTimers()
  expect(first.click).toHaveBeenCalledOnce()
  expect(second.click).not.toHaveBeenCalled()
})

test.each([
  ["the list has begun by itself", (host: TapHost) => tapAgain(host, 0)],
  ["you left before the list was there", dropTaps],
])("the script comes too late, %s: it keeps nothing", (_, end) => {
  const document = new EventTarget()
  const host = { document, setTimeout, clearTimeout } as unknown as TapHost
  end(host)
  const listens = vi.spyOn(document, "addEventListener")
  keepTaps(host)
  expect(listens).not.toHaveBeenCalled()
})

test("you left while it kept them: none is tapped on another page", () => {
  const { host, tap } = aPage()
  const [before, after] = [aButton(), aButton()]
  tap(before)
  vi.runAllTimers()
  dropTaps(host)
  tap(after)
  vi.runAllTimers()
  tapAgain(host, PAUSE_MS)
  vi.runAllTimers()
  expect(before.click).not.toHaveBeenCalled()
  expect(after.click).not.toHaveBeenCalled()
})

test("a tap that starts the page itself is React's, not ours", () => {
  const { host, tap } = aPage()
  const button = aButton()
  tap(button)
  stopKeepingTaps(host)
  vi.runAllTimers()
  tapAgain(host, PAUSE_MS)
  expect(button.click).not.toHaveBeenCalled()
})

test("from then on nothing is kept, and what is gone isn't tapped", () => {
  const { host, tap } = aPage()
  const [gone, after] = [aButton(false), aButton()]
  tap(gone)
  vi.runAllTimers()
  stopKeepingTaps(host)
  tap(after)
  vi.runAllTimers()
  tapAgain(host, PAUSE_MS)
  expect(gone.click).not.toHaveBeenCalled()
  expect(after.click).not.toHaveBeenCalled()
})

test("a page without the script has none", () => {
  const host = {} as TapHost
  stopKeepingTaps(host)
  expect(() => tapAgain(host, PAUSE_MS)).not.toThrow()
})

// Inline in the page: nothing from its module is in scope.
test("it runs on its own", () => {
  const { host, tap } = aPage((window) =>
    runInNewContext(earlyTapsScript, { window })
  )
  const button = aButton()
  tap(button)
  vi.runAllTimers()
  tapAgain(host, PAUSE_MS)
  expect(button.click).toHaveBeenCalledOnce()
})

test("it can't close its <script> tag", () => {
  expect(earlyTapsScript).not.toMatch(/<\/script|<!--/i)
})
