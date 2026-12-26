import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vite-plus/test"
import { sayInToast, sayWith } from "./says.ts"

// DN-70: the messages over the Leads list. How they look: toast.browser.test.
beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

function made(isThere = true) {
  const app = { isThere }
  const add = vi.fn<(message: { id?: string; title?: unknown }) => string>()
  const close = vi.fn<(id?: string) => void>()
  return { app, add, close, say: sayWith({ add, close }, () => app.isThere) }
}

describe("a message", () => {
  test("the last decision has Undo, and one place", () => {
    const { add, close, say } = made()
    const undo = vi.fn<() => void>()
    say.done("Saved", "Larkhaven", undo)
    expect(add).toHaveBeenCalledWith({
      id: "leads-last",
      title: "Saved",
      description: "Larkhaven",
      actionProps: { children: "Undo", onClick: undo },
    })
    say.close()
    expect(close).toHaveBeenCalledWith("leads-last")
  })

  test("sooner than the app's messages: it waits for them, the last one only", () => {
    const { app, add, say } = made(false)
    say.done("Saved", "One", () => {})
    say.done("Dismissed", "Two", () => {})
    say.tell("That lead is gone", "Three")
    vi.advanceTimersByTime(500)
    expect(add).not.toHaveBeenCalled()
    app.isThere = true
    vi.advanceTimersByTime(100)
    expect(add.mock.calls.map(([{ title }]) => title)).toEqual([
      "Dismissed",
      "That lead is gone",
    ])
    vi.advanceTimersByTime(1000)
    expect(add).toHaveBeenCalledTimes(2)
  })

  test("one that is added can be opened, and the next one takes its place", () => {
    const { add, close, say } = made()
    const open = vi.fn<() => void>()
    say.tell("Added", "Larkhaven", open)
    say.tell("Added", "Jordan Sample", open)
    expect(add.mock.calls.map(([{ id }]) => id)).toEqual([
      "leads-added",
      "leads-added",
    ])
    const [{ actionProps }] = add.mock.lastCall as unknown as [
      { actionProps: { children: string; onClick: () => void } },
    ]
    expect(actionProps.children).toBe("Open")
    actionProps.onClick()
    expect(close).toHaveBeenCalledExactlyOnceWith("leads-added")
    expect(open).toHaveBeenCalledOnce()
  })

  test("closed before they are there: it never comes", () => {
    const { app, add, say } = made(false)
    say.done("Saved", "One", () => {})
    say.close()
    app.isThere = true
    vi.advanceTimersByTime(1000)
    expect(add).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })
})

test("in the app, it waits for the place where messages are drawn", () => {
  const querySelector = vi.fn<(of: string) => object | null>(() => null)
  vi.stubGlobal("document", { querySelector })
  sayInToast.tell("Already saved", "Larkhaven")
  expect(querySelector).toHaveBeenCalledWith('[data-slot="toast-viewport"]')
  expect(vi.getTimerCount()).toBe(1)
  querySelector.mockReturnValue({})
  vi.advanceTimersByTime(100)
  expect(vi.getTimerCount()).toBe(0)
  vi.unstubAllGlobals()
})
