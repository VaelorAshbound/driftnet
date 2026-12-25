import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test"
import { BACK_MS, newConnection } from "./connection.ts"

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

function device(onLine = true) {
  const host = Object.assign(new EventTarget(), {
    navigator: { onLine },
    location: { pathname: "/more/costs" },
  })
  const connection = newConnection(() => host)
  const changed = vi.fn<() => void>()
  const go = (to: boolean) => {
    host.navigator.onLine = to
    host.dispatchEvent(new Event(to ? "online" : "offline"))
  }
  return { host, connection, changed, go, is: () => connection.state().is }
}

test("lost, and back: that is said for a moment", () => {
  const { connection, changed, go, is } = device()
  const stop = connection.subscribe(changed)
  expect(changed).not.toHaveBeenCalled()
  go(false)
  expect(is()).toBe("offline")
  go(true)
  expect(is()).toBe("back")
  vi.advanceTimersByTime(BACK_MS)
  expect(is()).toBe("online")
  expect(changed).toHaveBeenCalledTimes(3)
  stop()
  go(false)
  expect(is()).toBe("online")
})

test("lost again before that moment is over", () => {
  const { connection, changed, go, is } = device()
  connection.subscribe(changed)
  go(false)
  go(true)
  go(false)
  vi.advanceTimersByTime(BACK_MS)
  expect(is()).toBe("offline")
})

test("opened without a connection: the page starts as the server drew it", () => {
  const { connection, changed, is } = device(false)
  expect(connection.first().is).toBe("online")
  connection.subscribe(changed)
  expect(is()).toBe("offline")
})

test("how old: the oldest of what this screen shows", () => {
  const { host, connection } = device(false)
  connection.loaded("jobs/overview", 50, true)
  expect(connection.asOf()).toBe(50)
  connection.loaded("jobs/list", 20, true)
  expect(connection.state().loadedAt).toBe(20)
  // Asked for again, it is as new as its last answer.
  connection.loaded("jobs/list", 60, true)
  expect(connection.state().loadedAt).toBe(50)
  host.location.pathname = "/leads"
  connection.look()
  expect(connection.state().loadedAt).toBeNull()
  expect(connection.asOf()).toBeNull()
})

test("what was read offline says nothing about our server", () => {
  const { connection, changed, go, is } = device(false)
  connection.subscribe(changed)
  connection.loaded("settings/get", 5, true)
  expect(is()).toBe("offline")
  go(true)
  expect(is()).toBe("back")
})

test("a network, but our server doesn't answer, until it does", () => {
  const { connection, is } = device()
  connection.loaded("spend/summary", 5, true)
  expect(connection.state()).toEqual({ is: "silent", loadedAt: 5 })
  // Whatever it was asked: another screen may ask for nothing that is kept.
  connection.answered()
  expect(is()).toBe("back")
  expect(connection.asOf()).toBeNull()
})
