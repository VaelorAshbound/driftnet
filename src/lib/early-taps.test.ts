import { runInNewContext } from "node:vm"
import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test"
import {
  earlyTapsScript,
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

/** A page that has run the script. `tap(null)`: beside every button. */
function aPage() {
  const document = new EventTarget()
  const host = { document, setTimeout } as unknown as TapHost
  runInNewContext(earlyTapsScript, { window: host })
  const tap = (button: object | null) => {
    const event = new Event("click")
    const target = { closest: () => button }
    Object.defineProperty(event, "target", { value: target })
    document.dispatchEvent(event)
  }
  return { host, tap }
}

test("the buttons tapped are tapped again, in their order, each once", () => {
  const { host, tap } = aPage()
  const [first, second] = [aButton(), aButton()]
  const order: string[] = []
  first.click.mockImplementation(() => void order.push("first"))
  second.click.mockImplementation(() => void order.push("second"))
  for (const button of [first, null, second, first]) tap(button)
  vi.runAllTimers()
  stopKeepingTaps(host)
  tapAgain(host)
  expect(order).toEqual(["first", "second"])
  tapAgain(host)
  expect(order).toHaveLength(2)
})

test("a tap that starts the page itself is React's, not ours", () => {
  const { host, tap } = aPage()
  const button = aButton()
  tap(button)
  stopKeepingTaps(host)
  vi.runAllTimers()
  tapAgain(host)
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
  tapAgain(host)
  expect(gone.click).not.toHaveBeenCalled()
  expect(after.click).not.toHaveBeenCalled()
})

test("a page without the script has none", () => {
  const host = {} as TapHost
  stopKeepingTaps(host)
  expect(() => tapAgain(host)).not.toThrow()
})

test("it can't close its <script> tag", () => {
  expect(earlyTapsScript).not.toMatch(/<\/script|<!--/i)
})
