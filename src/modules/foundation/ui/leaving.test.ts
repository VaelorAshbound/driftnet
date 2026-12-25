import { expect, test } from "vite-plus/test"
import { vi } from "vite-plus/test"
import { GONE_WITHIN, pageGoes, unlessGoing } from "./leaving.ts"

test("the browser asks for what you typed, until the page is replaced", () => {
  let typed = false
  const asks = unlessGoing(() => typed)
  expect(asks()).toBe(false)
  typed = true
  expect(asks()).toBe(true)
  pageGoes()
  expect(asks()).toBe(false)
})

test("stopped on its way out, the page asks again", () => {
  vi.useFakeTimers()
  const asks = unlessGoing(() => true)
  pageGoes()
  vi.advanceTimersByTime(GONE_WITHIN - 1)
  expect(asks()).toBe(false)
  vi.advanceTimersByTime(1)
  expect(asks()).toBe(true)
  vi.useRealTimers()
})
