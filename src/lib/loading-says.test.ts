import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test"
import { LOADING_SAYS_AFTER, loadingSays, sayLoading } from "./loading-says.ts"

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

/** What the region said, in order, while a status line lived. */
function listen() {
  const said: string[] = []
  const stop = loadingSays.subscribe(() => void said.push(loadingSays.words()))
  return { said, stop }
}

test("a line that came with its words is said after a moment, once", () => {
  const { said, stop } = listen()
  const came = { current: true }
  const leave = sayLoading("Loading jobs", came)
  vi.advanceTimersByTime(LOADING_SAYS_AFTER - 1)
  expect(said).toEqual([])
  vi.advanceTimersByTime(1)
  expect(said).toEqual(["Loading jobs"])
  leave?.()
  expect(said).toEqual(["Loading jobs", ""])
  // Tried again on the same screen: the line's own change is read.
  sayLoading("Loading jobs", came)
  vi.advanceTimersByTime(LOADING_SAYS_AFTER)
  expect(said).toHaveLength(2)
  stop()
})

test("what is there at once isn't announced as loading", () => {
  const { said, stop } = listen()
  const leave = sayLoading("Loading jobs", { current: true })
  vi.advanceTimersByTime(LOADING_SAYS_AFTER - 1)
  leave?.()
  vi.advanceTimersByTime(LOADING_SAYS_AFTER)
  expect(said).toEqual([])
  stop()
})

// Devices has two: one done loading silenced the other.
test("two lines on a screen: the last one said stays until it is done", () => {
  const { said, stop } = listen()
  const first = sayLoading("Loading your devices", { current: true })
  const second = sayLoading("Loading your passkeys", { current: true })
  vi.advanceTimersByTime(LOADING_SAYS_AFTER)
  first?.()
  expect(loadingSays.words()).toBe("Loading your passkeys")
  second?.()
  expect(said).toEqual(["Loading your devices", "Loading your passkeys", ""])
  stop()
})

test.each(["Costs loaded.", ""])(
  "a line that came with %j is left alone",
  (line) => {
    const { said, stop } = listen()
    const came = { current: true }
    expect(sayLoading(line, came)).toBeUndefined()
    vi.advanceTimersByTime(LOADING_SAYS_AFTER)
    expect(said).toEqual([])
    expect(came.current).toBe(false)
    stop()
  }
)

test("nobody is told once they stopped listening", () => {
  const { said, stop } = listen()
  stop()
  const leave = sayLoading("Loading jobs", { current: true })
  vi.advanceTimersByTime(LOADING_SAYS_AFTER)
  leave?.()
  expect(said).toEqual([])
})
