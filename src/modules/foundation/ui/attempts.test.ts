import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test"
import { attempts } from "./attempts.ts"

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

const DONE = { kind: "done" } as const
const window = (onLine = true) =>
  Object.assign(new EventTarget(), { navigator: { onLine } })

test("one at a time, and free again after it", async () => {
  const flow = attempts("confirm", {})
  let answer: (value: typeof DONE) => void = () => {}
  const first = flow.attempt(
    () => new Promise<typeof DONE>((resolve) => (answer = resolve))
  )
  expect(flow.state().busy).toBe(true)
  const second = vi.fn<() => Promise<typeof DONE>>()
  expect(await flow.attempt(second)).toBeUndefined()
  expect(second).not.toHaveBeenCalled()
  answer(DONE)
  expect(await first).toEqual(DONE)
  expect(flow.state().busy).toBe(false)
})

test("a page that leaves stays busy, but only once it is done", async () => {
  const flow = attempts("reset", {})
  await flow.attempt(async () => ({ kind: "failed" }), { leaves: true })
  expect(flow.state()).toMatchObject({ busy: false, trouble: "failed" })
  await flow.attempt(async () => DONE, { leaves: true })
  expect(flow.state()).toMatchObject({ busy: true, trouble: null })
})

test("too many tries: the minutes count down, then you may again", async () => {
  const flow = attempts("confirm", {})
  const stop = flow.watch(window())
  await flow.attempt(async () => ({ kind: "limited", seconds: 90 }))
  expect(flow.state().minutes).toBe(2)
  expect(await flow.attempt(async () => DONE)).toBeUndefined()

  const changed = vi.fn<() => void>()
  const unsubscribe = flow.subscribe(changed)
  vi.advanceTimersByTime(31_000)
  expect(flow.state()).toMatchObject({ minutes: 1, trouble: null })
  vi.advanceTimersByTime(60_000)
  expect(flow.state()).toMatchObject({ minutes: 0, trouble: "waited" })
  // Told only when the words change.
  expect(changed).toHaveBeenCalledTimes(2)
  unsubscribe()
  expect(await flow.attempt(async () => DONE)).toEqual(DONE)
  expect(changed).toHaveBeenCalledTimes(2)
  stop()
})

test("no connection: nothing is sent until it's back", async () => {
  const flow = attempts("confirm", {})
  const host = window(false)
  const stop = flow.watch(host)
  expect(flow.state().offline).toBe(true)
  expect(await flow.attempt(async () => DONE)).toBeUndefined()
  host.navigator.onLine = true
  host.dispatchEvent(new Event("online"))
  expect(await flow.attempt(async () => DONE)).toEqual(DONE)
  stop()
  host.navigator.onLine = false
  host.dispatchEvent(new Event("offline"))
  expect(flow.state().offline).toBe(false)
})
