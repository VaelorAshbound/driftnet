import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vite-plus/test"
import type { deviceMemory, LastSignIn } from "../device-memory.ts"
import type { devicePasskeys } from "../device-passkeys.ts"
import type { Ask, PasskeyAnswer } from "../passkey.ts"
import { signInFlow } from "./flow.ts"

// DN-18: the sign-in screen's passkeys without their looks. The device and
// the server: ../passkey.test.ts.
type Passkeys = typeof devicePasskeys
type Memory = typeof deviceMemory

/** A device that waits until the test answers for it. */
function prompt() {
  const open: { ask: Ask; answer: (answer: PasskeyAnswer) => void }[] = []
  const start = (ask: Ask) =>
    new Promise<PasskeyAnswer>((answer) => {
      open.push({ ask, answer })
      ask.signal.addEventListener("abort", () => answer({ kind: "cancelled" }))
    })
  return { open, start }
}

type Listener = (event: { key: string }) => void
let leave = () => {}

function screen({
  last = null as LastSignIn | null,
  canAutofill = async () => true,
  checksFingers = async () => true,
  mayOffer = true,
  onLine = true,
} = {}) {
  const { open, start } = prompt()
  const passkeys = {
    signIn: vi.fn<Passkeys["signIn"]>(start),
    add: vi.fn<Passkeys["add"]>(start),
    canAutofill,
    checksFingers,
  }
  const memory = {
    last: () => last,
    signedIn: vi.fn<Memory["signedIn"]>(),
    mayOffer: () => mayOffer,
    passkeyAdded: vi.fn<Memory["passkeyAdded"]>(),
    passkeyGone: vi.fn<Memory["passkeyGone"]>(),
    offerDeclined: vi.fn<Memory["offerDeclined"]>(),
  }
  const onDone = vi.fn<() => void>()
  const flow = signInFlow({ onDone, passkeys, memory })
  const listeners = new Map<string, Listener>()
  const host = {
    navigator: { onLine },
    addEventListener: (type: string, listener: Listener) =>
      void listeners.set(type, listener),
    removeEventListener: (type: string) => void listeners.delete(type),
  }
  leave = flow.watch(host as unknown as Parameters<typeof flow.watch>[0])
  const happens = (type: string, key = "") => listeners.get(type)?.({ key })
  /** The prompt opened last, once there are `count` of them. */
  const prompted = async (count = 1) => {
    await vi.waitFor(() => expect(open).toHaveLength(count))
    const newest = open[count - 1]
    if (!newest) throw new Error("no prompt")
    return newest
  }
  return { flow, passkeys, memory, onDone, happens, host, open, prompted }
}

const settled = () => new Promise((resolve) => setTimeout(resolve))

beforeEach(() => {
  vi.stubGlobal("fetch", async () => Response.json({ user: {} }))
})
afterEach(() => {
  leave()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe("the passkey's button", () => {
  test("waits for the device, then you are in", async () => {
    const { flow, memory, onDone, prompted } = screen()
    void flow.askPasskey()
    expect(flow.state()).toMatchObject({
      step: "device",
      busy: false,
      focus: { field: "sign-in-title" },
    })
    const { ask, answer } = await prompted()
    ask.onAnswered("a passkey")
    expect(flow.state()).toMatchObject({ step: "device", busy: true })
    answer({ kind: "done" })
    await vi.waitFor(() => expect(onDone).toHaveBeenCalledOnce())
    expect(memory.signedIn).toHaveBeenCalledWith("passkey")
    // No offer of what you just used.
    expect(flow.state().step).toBe("device")
  })

  test.each([
    [{ kind: "cancelled" }, "cancelled", "passkey"],
    [{ kind: "expired" }, "expired", "passkey"],
    [{ kind: "failed" }, "failed", "passkey"],
    [{ kind: "no-passkeys" }, "no-passkeys", "email"],
    [{ kind: "unknown-passkey" }, "unknown-passkey", "email"],
  ] as const)("%j: back at the start, and why", async (how, trouble, field) => {
    const { flow, memory, onDone, prompted } = screen()
    void flow.askPasskey()
    ;(await prompted()).answer(how)
    await vi.waitFor(() => expect(flow.state().step).toBe("password"))
    expect(flow.state()).toMatchObject({
      busy: false,
      trouble: null,
      passkeyTrouble: trouble,
      focus: { field },
    })
    expect(onDone).not.toHaveBeenCalled()
    expect(memory.passkeyGone).toHaveBeenCalledTimes(
      how.kind === "unknown-passkey" ? 1 : 0
    )
  })

  test("too many tries: it waits, and asks nobody meanwhile", async () => {
    const { flow, passkeys, prompted } = screen({ last: "passkey" })
    const list = await prompted()
    void flow.askPasskey()
    expect(list.ask.signal.aborted).toBe(true)
    ;(await prompted(2)).answer({ kind: "limited", seconds: 60 })
    await vi.waitFor(() => expect(flow.state().minutes).toBe(1))
    expect(flow.state()).toMatchObject({
      step: "password",
      trouble: null,
      passkeyTrouble: null,
      focus: { field: "passkey" },
    })
    await flow.askPasskey()
    await settled()
    expect(passkeys.signIn).toHaveBeenCalledTimes(2)
  })

  test("does nothing without a connection", async () => {
    const { flow, passkeys, host, happens } = screen()
    host.navigator.onLine = false
    happens("offline")
    await flow.askPasskey()
    expect(passkeys.signIn).not.toHaveBeenCalled()
    expect(flow.state().step).toBe("password")
  })
})

describe("cancelling", () => {
  test.each(["Cancel", "Escape"])("%s closes the prompt", async (how) => {
    const { flow, happens, prompted } = screen()
    void flow.askPasskey()
    const { ask } = await prompted()
    happens("keydown", "a")
    expect(flow.state().step).toBe("device")
    if (how === "Cancel") flow.cancel()
    else happens("keydown", "Escape")
    expect(ask.signal.aborted).toBe(true)
    expect(flow.state()).toMatchObject({
      step: "password",
      passkeyTrouble: "cancelled",
      focus: { field: "passkey" },
    })
    // The prompt's own end says nothing new.
    const after = flow.state()
    await settled()
    expect(flow.state()).toBe(after)
  })

  test("isn't possible any more once the device has answered", async () => {
    const { flow, prompted } = screen()
    void flow.askPasskey()
    const { ask } = await prompted()
    ask.onAnswered("a passkey")
    flow.cancel()
    expect(ask.signal.aborted).toBe(false)
    expect(flow.state().step).toBe("device")
  })

  test("Escape elsewhere changes nothing", () => {
    const { flow, happens } = screen()
    const before = flow.state()
    happens("keydown", "Escape")
    expect(flow.state()).toBe(before)
  })
})

test("what came of the passkey is gone once you try the password", async () => {
  const { flow } = screen()
  void flow.askPasskey()
  flow.cancel()
  const typed = new FormData()
  typed.set("email", "owner@example.com")
  typed.set("password", "correct horse battery")
  await flow.send(typed)
  expect(flow.state()).toMatchObject({
    passkeyTrouble: null,
    trouble: "not-human",
  })
})

describe("the email field's list", () => {
  test("offers it where somebody signed in before", async () => {
    const { flow, passkeys, memory, onDone, prompted } = screen({
      last: "password",
    })
    const { ask, answer } = await prompted()
    expect(passkeys.signIn).toHaveBeenCalledWith(expect.anything(), {
      autofill: true,
    })
    expect(flow.state()).toMatchObject({
      step: "password",
      last: "password",
      autofill: true,
      busy: false,
      focus: null,
    })
    ask.onAnswered("a passkey")
    expect(flow.state().busy).toBe(true)
    answer({ kind: "done" })
    await vi.waitFor(() => expect(onDone).toHaveBeenCalledOnce())
    expect(memory.signedIn).toHaveBeenCalledWith("passkey")
  })

  test.each([
    ["nobody did", { last: null }],
    ["the browser can't", { canAutofill: async () => false }],
    [
      "the browser fails",
      { canAutofill: () => Promise.reject(new Error("no")) },
    ],
  ])("not when %s", async (_, how) => {
    const { flow, passkeys } = screen({ last: "passkey", ...how })
    await settled()
    expect(passkeys.signIn).not.toHaveBeenCalled()
    expect(flow.state().autofill).toBe(false)
  })

  test("without a connection it waits for one", async () => {
    const { flow, passkeys, host, happens, prompted } = screen({
      last: "passkey",
      onLine: false,
    })
    await settled()
    expect(passkeys.signIn).not.toHaveBeenCalled()
    host.navigator.onLine = true
    happens("online")
    await prompted()
    expect(flow.state()).toMatchObject({ offline: false, autofill: true })
  })

  test("a short loss of the connection leaves an open one alone", async () => {
    const { host, happens, open, prompted } = screen({ last: "passkey" })
    const { ask } = await prompted()
    for (const onLine of [false, true]) {
      host.navigator.onLine = onLine
      happens(onLine ? "online" : "offline")
      await settled()
    }
    expect(ask.signal.aborted).toBe(false)
    expect(open).toHaveLength(1)
  })

  test("one that ended is asked for again with the next connection", async () => {
    const { passkeys, happens, prompted } = screen({ last: "passkey" })
    ;(await prompted()).answer({ kind: "failed" })
    await settled()
    happens("online")
    await prompted(2)
    expect(passkeys.signIn.mock.lastCall?.[1]).toEqual({ autofill: true })
  })

  test("nothing is asked for once you have left", async () => {
    const { happens, open, prompted } = screen({ last: "passkey" })
    await prompted()
    vi.useFakeTimers({ now: Date.now() + 5 * 60_000 })
    happens("focus")
    happens("focus")
    leave()
    await vi.advanceTimersByTimeAsync(5000)
    expect(open).toHaveLength(1)
  })

  test("not anew while the one you chose is on its way", async () => {
    const { happens, open, prompted } = screen({ last: "passkey" })
    const { ask } = await prompted()
    ask.onAnswered("a passkey")
    happens("online")
    await settled()
    expect(ask.signal.aborted).toBe(false)
    expect(open).toHaveLength(1)
  })

  test("not when you have moved on meanwhile", async () => {
    const { flow, passkeys } = screen({ last: "passkey" })
    flow.go("code")
    await settled()
    expect(passkeys.signIn).not.toHaveBeenCalled()
  })

  test("its end is no news, until you chose one", async () => {
    const { flow, prompted } = screen({ last: "passkey" })
    const { answer } = await prompted()
    const before = flow.state()
    answer({ kind: "failed" })
    await settled()
    expect(flow.state()).toBe(before)
  })

  test("chosen and refused, it says so, and offers it again", async () => {
    const { flow, prompted } = screen({ last: "passkey" })
    const { ask, answer } = await prompted()
    ask.onAnswered("a passkey")
    answer({ kind: "expired" })
    await prompted(2)
    expect(flow.state()).toMatchObject({
      step: "password",
      busy: false,
      passkeyTrouble: "expired",
    })
  })

  test("comes back after a cancelled prompt", async () => {
    const { flow, passkeys, prompted } = screen({ last: "passkey" })
    await prompted()
    void flow.askPasskey()
    await prompted(2)
    flow.cancel()
    await prompted(3)
    expect(passkeys.signIn.mock.calls.map(([, how]) => how?.autofill)).toEqual([
      true,
      undefined,
      true,
    ])
  })

  test("is asked for anew when you come back after a while", async () => {
    const { happens, open, prompted } = screen({ last: "passkey" })
    const { ask } = await prompted()
    const start = Date.now()
    vi.spyOn(Date, "now").mockReturnValue(start + 3 * 60_000)
    happens("focus")
    await settled()
    expect(open).toHaveLength(1)
    vi.spyOn(Date, "now").mockReturnValue(start + 5 * 60_000)
    happens("focus")
    await prompted(2)
    expect(ask.signal.aborted).toBe(true)
    vi.restoreAllMocks()
  })

  // The prompt of the one you chose gives the focus back just before its
  // answer: a new list would throw that away.
  test("isn't asked for anew when you come back with an answer", async () => {
    const { flow, happens, open, prompted } = screen({ last: "passkey" })
    const { ask } = await prompted()
    vi.useFakeTimers({ now: Date.now() + 4.5 * 60_000 })
    happens("focus")
    await vi.advanceTimersByTimeAsync(100)
    ask.onAnswered("a passkey")
    await vi.advanceTimersByTimeAsync(5000)
    expect(ask.signal.aborted).toBe(false)
    expect(open).toHaveLength(1)
    expect(flow.state().busy).toBe(true)
  })

  test("closes with the page", async () => {
    const { prompted } = screen({ last: "passkey" })
    const { ask } = await prompted()
    leave()
    expect(ask.signal.aborted).toBe(true)
  })
})

describe("after the password", () => {
  const code = new FormData()
  code.set("code", "204816")

  async function signedIn(how?: Parameters<typeof screen>[0]) {
    const all = screen(how)
    all.flow.go("code")
    await all.flow.send(code)
    expect(all.memory.signedIn).toHaveBeenCalledWith("password")
    return all
  }

  test("a device that checks fingers is offered a passkey", async () => {
    const { flow, memory, onDone, prompted } = await signedIn()
    expect(flow.state()).toMatchObject({
      step: "offer",
      busy: false,
      focus: { field: "sign-in-title" },
    })
    expect(onDone).not.toHaveBeenCalled()
    void flow.addPasskey()
    expect(flow.state().step).toBe("adding")
    ;(await prompted()).answer({ kind: "done" })
    await vi.waitFor(() => expect(onDone).toHaveBeenCalledOnce())
    expect(memory.passkeyAdded).toHaveBeenCalledOnce()
  })

  test.each([
    ["it said no before, or has one", { mayOffer: false }],
    ["it can't check a finger", { checksFingers: async () => false }],
    [
      "it doesn't say",
      { checksFingers: () => Promise.reject(new Error("no")) },
    ],
  ])("straight into the app when %s", async (_, how) => {
    const { flow, onDone } = await signedIn(how)
    expect(onDone).toHaveBeenCalledOnce()
    expect(flow.state().step).toBe("code")
  })

  test("nor does the offer keep you when its script never comes", async () => {
    vi.useFakeTimers()
    const { flow, onDone } = screen({
      checksFingers: () => new Promise(() => {}),
    })
    flow.go("code")
    void flow.send(code)
    await vi.advanceTimersByTimeAsync(3000)
    expect(onDone).toHaveBeenCalledOnce()
  })

  test("Not now is remembered", async () => {
    const { flow, memory, onDone } = await signedIn()
    flow.notNow()
    expect(memory.offerDeclined).toHaveBeenCalledOnce()
    expect(onDone).toHaveBeenCalledOnce()
  })

  test("a device that has one already goes on into the app", async () => {
    const { flow, memory, onDone, prompted } = await signedIn()
    void flow.addPasskey()
    ;(await prompted()).answer({ kind: "here-already" })
    await vi.waitFor(() => expect(onDone).toHaveBeenCalledOnce())
    expect(memory.passkeyAdded).toHaveBeenCalledOnce()
  })

  test.each([
    ["cancelled", "not-added"],
    ["failed", "failed"],
    ["not-fresh", "failed"],
  ] as const)("%s: the offer again, and why", async (kind, trouble) => {
    const { flow, memory, onDone, prompted } = await signedIn()
    void flow.addPasskey()
    ;(await prompted()).answer({ kind })
    await vi.waitFor(() => expect(flow.state().step).toBe("offer"))
    expect(flow.state().trouble).toBe(trouble)
    expect(memory.passkeyAdded).not.toHaveBeenCalled()
    expect(onDone).not.toHaveBeenCalled()
  })

  test("Cancel leads back to the offer too", async () => {
    const { flow, prompted } = await signedIn()
    void flow.addPasskey()
    const { ask } = await prompted()
    flow.cancel()
    expect(ask.signal.aborted).toBe(true)
    expect(flow.state()).toMatchObject({ step: "offer", trouble: "not-added" })
  })

  test("without a connection nothing is added", async () => {
    const { flow, passkeys, host, happens } = await signedIn()
    host.navigator.onLine = false
    happens("offline")
    await flow.addPasskey()
    expect(passkeys.add).not.toHaveBeenCalled()
  })
})
