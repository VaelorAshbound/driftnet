import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test"
import { inTime, TooLate } from "./in-time.ts"

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

test("what comes in time comes through, and nothing is left waiting", async () => {
  expect(await inTime(Promise.resolve("here"))).toBe("here")
  await expect(inTime(Promise.reject(new Error("no")))).rejects.toThrow("no")
  expect(vi.getTimerCount()).toBe(0)
})

test("no answer in ten seconds is a failure", async () => {
  const failed = vi.fn<(reason: Error) => void>()
  void inTime(new Promise(() => {})).catch(failed)
  await vi.advanceTimersByTimeAsync(9999)
  expect(failed).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  expect(failed).toHaveBeenCalledTimes(1)
  expect(failed.mock.calls[0]?.[0]).toBeInstanceOf(TooLate)
})

test("or in less", async () => {
  const failed = vi.fn<(reason: Error) => void>()
  void inTime(new Promise(() => {}), 50).catch(failed)
  await vi.advanceTimersByTimeAsync(50)
  expect(failed).toHaveBeenCalledTimes(1)
})
