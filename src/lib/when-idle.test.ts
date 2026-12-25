import { afterEach, expect, test, vi } from "vite-plus/test"
import { whenIdle } from "./when-idle.ts"

afterEach(() => vi.useRealTimers())

test("waits for the browser to have nothing to do", () => {
  const waiting = new Map<number, () => void>()
  const page = {
    requestIdleCallback: (run: () => void) => {
      waiting.set(7, run)
      return 7
    },
    cancelIdleCallback: (id: number) => void waiting.delete(id),
  }
  const run = vi.fn<() => void>()
  const stop = whenIdle(run, page)
  expect(run).not.toHaveBeenCalled()
  waiting.get(7)?.()
  expect(run).toHaveBeenCalledOnce()
  stop()
  expect(waiting.size).toBe(0)
})

// Safari has no requestIdleCallback.
test("a browser that can't say: after a moment, unless called off", () => {
  vi.useFakeTimers()
  const run = vi.fn<() => void>()
  whenIdle(run, {})
  const stop = whenIdle(run, {})
  stop()
  expect(run).not.toHaveBeenCalled()
  vi.runAllTimers()
  expect(run).toHaveBeenCalledOnce()
})
