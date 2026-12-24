import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test"
import { newCookie, onNewCookie, withCookie } from "./cookie-turn.ts"

// DN-19: a late "signed out" for the old cookie must not clear the new one.
beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

/** Something on its way, until the test lets it arrive. */
function onItsWay(name: string, log: string[]) {
  let arrive = () => {}
  const call = () => {
    log.push(`${name} starts`)
    return new Promise<void>((resolve) => {
      arrive = () => {
        log.push(`${name} ends`)
        resolve()
      }
    })
  }
  return { call, arrive: () => arrive() }
}
const settle = () => vi.advanceTimersByTimeAsync(0)

test("a new sign-in waits for what was asked, and later questions for it", async () => {
  const log: string[] = []
  const list = onItsWay("list", log)
  const signIn = onItsWay("sign-in", log)
  const later = onItsWay("later", log)
  void withCookie(list.call)
  await settle()
  void newCookie(signIn.call)
  void withCookie(later.call)
  await settle()
  expect(log).toEqual(["list starts"])
  list.arrive()
  await settle()
  signIn.arrive()
  await settle()
  expect(log).toEqual([
    "list starts",
    "list ends",
    "sign-in starts",
    "sign-in ends",
    "later starts",
  ])
  later.arrive()
})

test("a question that hangs holds it up for five seconds at most", async () => {
  const log: string[] = []
  const list = onItsWay("list", log)
  void withCookie(list.call)
  await settle()
  void newCookie(async () => void log.push("signed in"))
  await vi.advanceTimersByTimeAsync(5000)
  expect(log).toEqual(["list starts", "signed in"])
  list.arrive()
})

test("one that fails is over too, on both sides", async () => {
  const lost = async () => {
    throw new TypeError("lost")
  }
  await expect(withCookie(lost)).rejects.toThrow("lost")
  await expect(newCookie(lost)).rejects.toThrow("lost")
  await expect(withCookie(async () => "here")).resolves.toBe("here")
})

test("who wants to know hears of it, until they don't", async () => {
  const heard = vi.fn<() => void>()
  const stop = onNewCookie(heard)
  await newCookie(async () => undefined)
  await settle()
  expect(heard).toHaveBeenCalledOnce()
  stop()
  await newCookie(async () => undefined)
  await settle()
  expect(heard).toHaveBeenCalledOnce()
})

test("a sign-in that starts in the same moment comes first", async () => {
  const log: string[] = []
  const list = onItsWay("list", log)
  const signIn = onItsWay("sign-in", log)
  void withCookie(list.call)
  void newCookie(signIn.call)
  await settle()
  expect(log).toEqual(["sign-in starts"])
  signIn.arrive()
  await settle()
  expect(log).toEqual(["sign-in starts", "sign-in ends", "list starts"])
  list.arrive()
})
