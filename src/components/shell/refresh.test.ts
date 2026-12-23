import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test"
// Loaded here, outside a test's own time: it brings the toasts with it.
import "#/modules/foundation/ui/update"
import { type Phase, pressRefresh, refresh } from "./refresh.ts"

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const router = {
  invalidate: async () => undefined,
  state: { matches: [] },
}

/** Presses Refresh; `work` is what the update file does. */
function press(
  work: () => Promise<boolean>,
  phase: Phase = "idle",
  load = async () => ({ refresh: work })
) {
  const phases: Phase[] = []
  const reload = vi.fn<() => void>()
  const done = refresh(
    { phase, setPhase: (next) => phases.push(next), router },
    load,
    reload
  )()
  return { phases, reload, done }
}

test("it turns long enough to be seen, says it's done, and goes", async () => {
  const { phases, reload } = press(async () => true)
  await vi.advanceTimersByTimeAsync(499)
  expect(phases).toEqual(["busy"])
  await vi.advanceTimersByTimeAsync(1)
  expect(phases).toEqual(["busy", "done"])
  await vi.advanceTimersByTimeAsync(1500)
  expect(phases).toEqual(["busy", "done", "idle"])
  expect(reload).not.toHaveBeenCalled()
})

test("it turns as long as the work takes", async () => {
  const { phases } = press(
    () => new Promise((done) => setTimeout(done, 3000, true))
  )
  await vi.advanceTimersByTimeAsync(2999)
  expect(phases).toEqual(["busy"])
  await vi.advanceTimersByTimeAsync(1)
  expect(phases).toEqual(["busy", "done"])
})

test("something else has the word (a toast, an error): it just goes", async () => {
  const { phases, done } = press(async () => false)
  await vi.advanceTimersByTimeAsync(500)
  await done
  expect(phases).toEqual(["busy", "idle"])
})

test("another press while it's at it does nothing", async () => {
  const work = vi.fn<() => Promise<boolean>>(async () => true)
  for (const phase of ["busy", "done"] as const) {
    const { phases, done } = press(work, phase)
    await done
    expect(phases).toEqual([])
  }
  expect(work).not.toHaveBeenCalled()
})

test("the file that does the work never came: the page loads again", async () => {
  const { phases, reload } = press(
    async () => true,
    "idle",
    async () => {
      throw new TypeError("Failed to fetch dynamically imported module")
    }
  )
  await vi.advanceTimersByTimeAsync(500)
  expect(reload).toHaveBeenCalledTimes(1)
  expect(phases).toEqual(["busy", "idle"])
})

test("the file hangs on a server that never answers: the page loads again", async () => {
  const { phases, reload } = press(
    async () => true,
    "idle",
    () => new Promise(() => {})
  )
  await vi.advanceTimersByTimeAsync(9999)
  expect(reload).not.toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(1)
  expect(reload).toHaveBeenCalledTimes(1)
  expect(phases).toEqual(["busy", "idle"])
})

test("in the app: the real file, and the real reload", async () => {
  const phases: Phase[] = []
  const circle = {
    phase: "idle",
    setPhase: (next: Phase) => phases.push(next),
    router,
  } as const
  const done = refresh(circle)()
  await import("#/modules/foundation/ui/update")
  await vi.advanceTimersByTimeAsync(2000)
  await done
  expect(phases).toEqual(["busy", "done", "idle"])

  const reload = vi.fn<() => void>()
  vi.stubGlobal("location", { reload })
  const failed = refresh(circle, async () => {
    throw new TypeError("gone")
  })()
  await vi.advanceTimersByTimeAsync(500)
  await failed
  expect(reload).toHaveBeenCalledTimes(1)
})

test("a tap elsewhere presses the circle; without one it does nothing", () => {
  const click = vi.fn<() => void>()
  const querySelector = vi.fn<(selector: string) => unknown>()
  vi.stubGlobal("document", { querySelector })
  pressRefresh()
  querySelector.mockReturnValue({ click })
  pressRefresh()
  vi.unstubAllGlobals()
  expect(querySelector).toHaveBeenLastCalledWith("[data-slot=refresh]")
  expect(click).toHaveBeenCalledTimes(1)
})
