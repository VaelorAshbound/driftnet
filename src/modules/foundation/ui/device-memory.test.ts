import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test"
import { deviceMemory as memory } from "./device-memory.ts"

let kept: Map<string, string>
beforeEach(() => {
  kept = new Map()
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => kept.get(key) ?? null,
      setItem: (key: string, value: string) => void kept.set(key, value),
      removeItem: (key: string) => void kept.delete(key),
    },
  })
})
afterEach(() => void vi.unstubAllGlobals())

test("remembers how somebody last signed in here", () => {
  expect(memory.last()).toBeNull()
  memory.signedIn("password")
  expect(memory.last()).toBe("password")
  memory.signedIn("passkey")
  expect(memory.last()).toBe("passkey")
})

test("anything else kept there is nothing", () => {
  kept.set("driftnet.last-sign-in", "<b>")
  expect(memory.last()).toBeNull()
})

test("a passkey is offered until there is one here, or a no", () => {
  expect(memory.mayOffer()).toBe(true)
  memory.signedIn("password")
  expect(memory.mayOffer()).toBe(true)
  for (const enough of [
    () => memory.signedIn("passkey"),
    memory.passkeyAdded,
    memory.offerDeclined,
  ]) {
    memory.passkeyGone()
    expect(memory.mayOffer()).toBe(true)
    enough()
    expect(memory.mayOffer()).toBe(false)
  }
})

test("a browser that keeps nothing is asked again each time", () => {
  const refuse = () => {
    throw new Error("no storage")
  }
  vi.stubGlobal("window", {
    localStorage: { getItem: refuse, setItem: refuse, removeItem: refuse },
  })
  memory.signedIn("passkey")
  memory.passkeyGone()
  expect(memory.last()).toBeNull()
  expect(memory.mayOffer()).toBe(true)
})

test("whether there is a passkey here, as far as it knows", () => {
  expect(memory.hasPasskey()).toBe(false)
  memory.passkeyAdded()
  expect(memory.hasPasskey()).toBe(true)
  memory.passkeyGone()
  expect(memory.hasPasskey()).toBe(false)
  memory.signedIn("passkey")
  expect(memory.hasPasskey()).toBe(true)
  memory.offerDeclined()
})
