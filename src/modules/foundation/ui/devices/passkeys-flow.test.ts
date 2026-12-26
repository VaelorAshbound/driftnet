import { eq, ne } from "drizzle-orm"
import { afterEach, describe, expect, test, vi } from "vite-plus/test"
import { named, openPrompt, useDevice } from "#test/support/device.ts"
import { captureLogs } from "#test/support/logs.ts"
import { useOwner } from "#test/support/sign-in.ts"
import { passkeys, sessions } from "../../schema.ts"
import { devicePasskeys } from "../device-passkeys.ts"
import { toast } from "#/components/ui/toast"
import { lookAgain, type PageHost, staysFor } from "../page-watch.ts"
import {
  DIALOG,
  NAME,
  passkeysFlow,
  renameButton,
  TITLE,
} from "./passkeys-flow.ts"

// DN-18: the Passkeys card without its looks, with our real server and a
// made-up device.
const owner = useOwner()
const mine = useDevice(owner)
let leave = () => {}
afterEach(() => leave())

/** The card on a page of someone signed in; `count` passkeys, each on a
 *  device of its own, the last one on this one. */
async function card({
  count = 0,
  onLine = true,
  signedIn = true,
  forget = devicePasskeys.forget,
} = {}) {
  const logs = captureLogs()
  const browser = await mine.browser(signedIn)
  for (let nth = 0; nth < count; nth += 1) {
    mine.another()
    const ask = { signal: new AbortController().signal, onAnswered: () => {} }
    expect(await devicePasskeys.add(ask)).toEqual({ kind: "done" })
  }
  const memory = {
    passkeyAdded: vi.fn<() => void>(),
    passkeyGone: vi.fn<() => void>(),
  }
  const flow = passkeysFlow({
    memory,
    passkeys: { ...devicePasskeys, forget },
  })
  const replace = vi.fn<(to: string | URL) => void>()
  const listeners = new Map<string, () => void>()
  const on = {
    addEventListener: (type: string, listener: () => void) =>
      void listeners.set(type, listener),
    removeEventListener: (type: string) => void listeners.delete(type),
  }
  const host = {
    ...on,
    navigator: { onLine },
    location: { pathname: "/more/devices", search: "", replace },
    document: { ...on, visibilityState: "visible" as const },
  } as unknown as PageHost & { navigator: { onLine: boolean } }
  leave = flow.watch(host)
  const happens = (type: string) => listeners.get(type)?.()
  if (onLine && signedIn)
    await vi.waitUntil(() => flow.state().passkeys?.length === count)
  const names = () => flow.state().passkeys?.map(({ name }) => name)
  const first = () => {
    const row = flow.state().passkeys?.[0]
    if (!row) throw new Error("no passkey")
    return row
  }
  const rename = (name: string) => {
    const typed = new FormData()
    typed.set("name", name)
    return flow.rename(typed)
  }
  return {
    flow,
    rename,
    browser,
    memory,
    host,
    happens,
    replace,
    logs,
    names,
    first,
  }
}

/** As if the owner had signed in that long ago. */
const age = (minutes: number) =>
  owner.db
    .update(sessions)
    .set({ createdAt: new Date(Date.now() - minutes * 60_000) })

describe("the list", () => {
  test("comes once there is a connection", async () => {
    const { flow, host, happens } = await card({ onLine: false })
    expect(flow.state()).toMatchObject({ offline: true, passkeys: null })
    expect(mine.visits.filter((path) => path.includes("list"))).toEqual([])
    host.navigator.onLine = true
    happens("online")
    await vi.waitFor(() => expect(flow.state().passkeys).toEqual([]))
    expect(flow.state().offline).toBe(false)
  })

  test("that didn't come can be asked for again", async () => {
    const { flow } = await card()
    const works = globalThis.fetch
    vi.stubGlobal("fetch", async () => new Response("", { status: 500 }))
    await flow.load()
    expect(flow.state()).toMatchObject({ failed: true, passkeys: null })
    vi.stubGlobal("fetch", works)
    await flow.load()
    expect(flow.state()).toMatchObject({ failed: false, passkeys: [] })
  })

  test("signed out meanwhile: to the sign-in page", async () => {
    const { replace } = await card({ signedIn: false })
    await vi.waitFor(() =>
      expect(replace).toHaveBeenCalledWith(
        "/sign-in?next=%2Fmore%2Fdevices&why=signed-out"
      )
    )
  })
})

describe("adding one", () => {
  test("waits for the device, then asks for its name", async () => {
    const { flow, memory, logs, first } = await card()
    const adding = flow.add()
    expect(flow.state()).toMatchObject({ dialog: "add", open: true })
    await adding
    const { id } = first()
    expect(flow.state()).toMatchObject({
      open: false,
      busy: false,
      renaming: id,
      focus: { field: NAME },
      said: { text: "Passkey added. Give it a name you’ll recognise." },
    })
    expect(memory.passkeyAdded).toHaveBeenCalledOnce()
    logs.expectLogged("foundation.passkey.registered")
  })

  test("another device added one meanwhile: ours gets the name", async () => {
    const { flow, rename, names } = await card()
    // As the other device's own page would.
    const theirs = mine.device
    const ask = { signal: new AbortController().signal, onAnswered: () => {} }
    await devicePasskeys.add(ask)
    mine.another()
    expect(mine.device).not.toBe(theirs)

    await flow.add()
    await rename("Laptop")
    expect(names()).toEqual(["Passkey", "Laptop"])
    const ours = flow.state().passkeys?.find(({ name }) => name === "Laptop")
    flow.askToRemove(ours?.id ?? "")
    await flow.remove()
    expect(names()).toEqual(["Passkey"])
    expect(mine.signalUnknownCredential).toHaveBeenCalledExactlyOnceWith({
      rpId: "app.example.com",
      credentialId: mine.device.credentialId,
    })
  })

  test("cancelled, nothing changed, and the prompt is gone", async () => {
    const { flow } = await card()
    mine.create.mockImplementation(openPrompt)
    const adding = flow.add()
    await vi.waitFor(() => expect(mine.create).toHaveBeenCalledOnce())
    flow.cancel()
    const after = flow.state()
    expect(after).toMatchObject({
      open: false,
      said: { text: "Nothing changed." },
    })
    await adding
    expect(flow.state()).toBe(after)
    expect(mine.create.mock.lastCall?.[0].signal.aborted).toBe(true)
    expect(await owner.db.$count(passkeys)).toBe(0)
  })

  test.each([
    ["NotAllowedError", "Nothing changed.", 0],
    ["InvalidStateError", "This device has a passkey for Driftnet already.", 1],
  ])("the device says %s", async (name, text, remembered) => {
    const { flow, memory } = await card()
    mine.create.mockRejectedValue(named(name))
    await flow.add()
    expect(flow.state()).toMatchObject({ open: false, said: { text } })
    expect(memory.passkeyAdded).toHaveBeenCalledTimes(remembered)
  })

  test("one whose answer was lost is there at the next try", async () => {
    const { flow, names } = await card()
    const works = globalThis.fetch
    vi.stubGlobal("fetch", async (path: string, init: RequestInit) => {
      const answer = await works(path, init)
      if (path.includes("verify")) throw new TypeError("lost")
      return answer
    })
    await flow.add()
    expect(flow.state().said?.text).toBe("That didn’t go through. Try again.")
    expect(names()).toEqual([])
    mine.create.mockRejectedValue(named("InvalidStateError"))
    await flow.add()
    expect(names()).toEqual(["Passkey"])
    expect(flow.state()).toMatchObject({
      open: false,
      renaming: null,
      said: { text: "This device has a passkey for Driftnet already." },
    })
  })

  test("here already: nothing else starts until the list is back", async () => {
    const { flow, first } = await card({ count: 1 })
    mine.create.mockRejectedValue(named("InvalidStateError"))
    const works = globalThis.fetch
    let arrive = () => {}
    vi.stubGlobal("fetch", async (path: string, init: RequestInit) => {
      if (path.includes("list"))
        await new Promise<void>((resolve) => (arrive = resolve))
      return works(path, init)
    })
    const adding = flow.add()
    await vi.waitFor(() => expect(flow.state().busy).toBe(true))
    flow.cancel()
    flow.askToRemove(first().id)
    expect(flow.state()).toMatchObject({ dialog: "add", open: true })
    arrive()
    await adding
    expect(flow.state()).toMatchObject({ open: false, busy: false })
  })

  test("the prompt closes with the page", async () => {
    const { flow } = await card()
    mine.create.mockImplementation(openPrompt)
    const adding = flow.add()
    await vi.waitFor(() => expect(mine.create).toHaveBeenCalledOnce())
    leave()
    expect(mine.create.mock.lastCall?.[0].signal.aborted).toBe(true)
    await adding
  })

  test("a browser that can't", async () => {
    const { flow } = await card()
    vi.stubGlobal("PublicKeyCredential", undefined)
    await flow.add()
    expect(flow.state().said?.text).toBe("This browser can’t use passkeys.")
  })

  test("on an old sign-in without a passkey, only a new one helps", async () => {
    const { flow } = await card()
    await age(16)
    await flow.add()
    expect(mine.create).not.toHaveBeenCalled()
    // Nor is the device asked for one it can't have.
    expect(mine.get).not.toHaveBeenCalled()
    expect(flow.state()).toMatchObject({ open: false, said: { again: true } })
  })

  test("not without a connection", async () => {
    const { flow, host, happens } = await card()
    host.navigator.onLine = false
    happens("offline")
    await flow.add()
    expect(flow.state().open).toBe(false)
    expect(mine.create).not.toHaveBeenCalled()
  })
})

describe("one thing at a time", () => {
  test("while a name is on its way, nothing else starts", async () => {
    const { flow, first, rename } = await card({ count: 1 })
    flow.startRename(first().id)
    const renaming = rename("Phone")
    const during = flow.state()
    expect(during.busy).toBe(true)
    await flow.add()
    flow.askToRemove(first().id)
    flow.startRename(first().id)
    flow.stopRename()
    await rename("Tablet")
    expect(flow.state()).toBe(during)
    await renaming
    expect(first().name).toBe("Phone")
  })

  test("without a connection neither is removed nor renamed", async () => {
    const { flow, first, rename, host, happens } = await card({ count: 1 })
    flow.askToRemove(first().id)
    host.navigator.onLine = false
    happens("offline")
    mine.visits = []
    await flow.remove()
    expect(flow.state()).toMatchObject({ open: true, busy: false })
    flow.cancel()
    flow.askToRemove(first().id)
    flow.startRename(first().id)
    expect(flow.state()).toMatchObject({ open: false, renaming: null })

    host.navigator.onLine = true
    happens("online")
    flow.startRename(first().id)
    host.navigator.onLine = false
    happens("offline")
    await rename("Phone")
    expect(flow.state().renaming).toBe(first().id)
    expect(mine.visits).toEqual([])
  })
})

describe("renaming one", () => {
  test("opens its name, saves it, and goes back to the button", async () => {
    const { flow, rename, names, first, logs } = await card({ count: 1 })
    const { id } = first()
    flow.onStartRename({ currentTarget: { value: id } })
    expect(flow.state()).toMatchObject({ renaming: id, focus: { field: NAME } })
    await rename("  Phone ")
    expect(names()).toEqual(["Phone"])
    expect(flow.state()).toMatchObject({
      renaming: null,
      busy: false,
      said: { text: "Renamed to Phone." },
      focus: { field: renameButton(id) },
    })
    expect(await owner.db.select().from(passkeys)).toMatchObject([
      { name: "Phone" },
    ])
    logs.expectLogged("foundation.passkey.renamed")
  })

  test("needs a name", async () => {
    const { flow, rename, first, names } = await card({ count: 1 })
    flow.startRename(first().id)
    await rename("  ")
    expect(flow.state()).toMatchObject({
      renaming: first().id,
      nameProblem: "Give it a name.",
      focus: { field: NAME },
    })
    flow.stopRename()
    expect(flow.state()).toMatchObject({
      renaming: null,
      focus: { field: renameButton(first().id) },
    })
    expect(names()).toEqual(["Passkey"])
  })

  test("Escape keeps the old one, any other key goes on", async () => {
    const { flow, first } = await card({ count: 1 })
    flow.startRename(first().id)
    flow.onNameKey({ key: "a" })
    expect(flow.state().renaming).toBe(first().id)
    flow.onNameKey({ key: "Escape" })
    expect(flow.state().renaming).toBeNull()
  })

  test("one that didn't go through keeps what was typed", async () => {
    const { flow, rename, first } = await card({ count: 1 })
    flow.startRename(first().id)
    vi.stubGlobal("fetch", async () => new Response("", { status: 500 }))
    await rename("Phone")
    expect(flow.state()).toMatchObject({
      renaming: first().id,
      busy: false,
      said: { text: "That didn’t go through. Try again." },
    })
  })
})

describe("removing one", () => {
  test("asks first, then it is gone, from the device too", async () => {
    const { flow, first, memory, logs } = await card({ count: 1 })
    const row = first()
    flow.onAskToRemove({ currentTarget: { value: row.id } })
    expect(flow.state()).toMatchObject({
      dialog: "remove",
      open: true,
      target: row,
    })
    const removing = flow.remove()
    // Too late for second thoughts.
    flow.cancel()
    expect(flow.state()).toMatchObject({ busy: true, open: true })
    await removing
    expect(flow.state()).toMatchObject({
      passkeys: [],
      busy: false,
      open: false,
      said: { text: "Passkey removed." },
      focus: { field: TITLE },
    })
    expect(await owner.db.$count(passkeys)).toBe(0)
    expect(memory.passkeyGone).toHaveBeenCalledOnce()
    await vi.waitFor(() =>
      expect(mine.signalUnknownCredential).toHaveBeenCalledWith({
        rpId: "app.example.com",
        credentialId: row.credentialId,
      })
    )
    logs.expectLogged("foundation.passkey.removed")
  })

  test("Keep it says nothing", async () => {
    const { flow, first } = await card({ count: 1 })
    flow.askToRemove(first().id)
    flow.cancel()
    expect(flow.state()).toMatchObject({ open: false, said: null })
    expect(await owner.db.$count(passkeys)).toBe(1)
  })

  test("another device's leaves this one's memory alone", async () => {
    const { flow, first, memory } = await card({ count: 2 })
    flow.askToRemove(first().id)
    await flow.remove()
    expect(flow.state().passkeys).toHaveLength(1)
    expect(memory.passkeyGone).not.toHaveBeenCalled()
  })

  test("the device is told before the page says so", async () => {
    let told = () => {}
    const asked = vi.fn<(id: string) => Promise<void>>(
      () => new Promise((done) => (told = done))
    )
    const { flow, first, memory } = await card({ count: 1, forget: asked })
    const { id, credentialId } = first()
    flow.askToRemove(id)
    const removing = flow.remove()
    await vi.waitFor(() => expect(asked).toHaveBeenCalledWith(credentialId))
    expect(flow.state()).toMatchObject({ busy: true, open: true, said: null })
    // Our own memory doesn't wait for it.
    expect(memory.passkeyGone).toHaveBeenCalledOnce()
    told()
    await removing
    expect(flow.state()).toMatchObject({
      busy: false,
      open: false,
      said: { text: "Passkey removed." },
    })
  })

  test("a device that doesn't answer keeps nobody waiting", async () => {
    const { flow, first } = await card({
      count: 1,
      forget: () => new Promise(() => {}),
    })
    flow.askToRemove(first().id)
    await flow.remove()
    expect(flow.state()).toMatchObject({ passkeys: [], busy: false })
  })

  test("one that is gone already is removed as well", async () => {
    const { flow, first } = await card({ count: 1 })
    await owner.db.delete(passkeys)
    flow.askToRemove(first().id)
    await flow.remove()
    expect(flow.state()).toMatchObject({
      passkeys: [],
      said: { text: "Passkey removed." },
    })
  })
})

test("a closing dialog gives the focus to what the last step wants", async () => {
  const { flow, first } = await card({ count: 1 })
  const title = { id: TITLE }
  vi.stubGlobal("document", {
    querySelectorAll: () => [{}],
    getElementById: (id: string) => (id === TITLE ? title : null),
  })
  flow.askToRemove(first().id)
  // Kept: back to the button that opened it.
  expect(flow.afterDialog()).toBe(true)
  await flow.remove()
  expect(flow.afterDialog()).toBe(title)
})

describe("on a sign-in of a while ago", () => {
  test("it asks who you are, then does what you asked", async () => {
    const { flow, first } = await card({ count: 2 })
    await age(16)
    flow.askToRemove(first().id)
    const dialogs: string[] = []
    flow.subscribe(() => {
      const { open, dialog } = flow.state()
      if (open && dialogs.at(-1) !== dialog) dialogs.push(dialog)
    })
    let focused: unknown
    mine.get.mockImplementationOnce(async (asked) => {
      focused = flow.state().focus
      return mine.get(asked)
    })
    await flow.remove()
    expect(dialogs).toEqual(["remove", "confirm"])
    expect(focused).toEqual({ field: DIALOG })
    expect(flow.state().passkeys).toHaveLength(1)
    // One sign-in on this browser, the new one.
    expect(await owner.db.$count(sessions)).toBe(1)
  })

  test("cancelled there, nothing is removed, ever", async () => {
    const { flow, first } = await card({ count: 1 })
    await age(16)
    mine.get.mockImplementation(openPrompt)
    flow.askToRemove(first().id)
    const removing = flow.remove()
    await vi.waitFor(() => expect(mine.get).toHaveBeenCalledOnce())
    flow.cancel()
    const after = flow.state()
    expect(after).toMatchObject({ open: false, said: { again: true } })
    await removing
    expect(flow.state()).toBe(after)
    expect(await owner.db.$count(passkeys)).toBe(1)
  })

  test("a passkey Driftnet doesn't have is no yes", async () => {
    const { flow, first } = await card({ count: 2 })
    const { id } = first()
    await age(16)
    // The one on this device; the other one is to go.
    await owner.db.delete(passkeys).where(ne(passkeys.id, id))
    flow.askToRemove(id)
    await flow.remove()
    expect(flow.state()).toMatchObject({ open: false, said: { again: true } })
    expect(flow.state().passkeys).toHaveLength(2)
    expect(await owner.db.$count(passkeys)).toBe(1)
  })

  test("too many tries there: it says how long", async () => {
    const { flow, first } = await card({ count: 1 })
    await age(16)
    const works = globalThis.fetch
    vi.stubGlobal("fetch", async (path: string, init: RequestInit) =>
      path.includes("generate-authenticate")
        ? new Response("", { status: 429, headers: { "retry-after": "60" } })
        : works(path, init)
    )
    flow.askToRemove(first().id)
    await flow.remove()
    expect(flow.state()).toMatchObject({
      open: false,
      said: { text: "Too many tries. Try again in 1 minute." },
    })
    expect(await owner.db.$count(passkeys)).toBe(1)
  })

  test("a device without the passkey: sign in again", async () => {
    const { flow, first } = await card({ count: 1 })
    await age(16)
    mine.get.mockRejectedValue(named("NotAllowedError"))
    flow.askToRemove(first().id)
    await flow.remove()
    expect(flow.state()).toMatchObject({ open: false, said: { again: true } })
    expect(await owner.db.$count(passkeys)).toBe(1)
  })
})

// DN-51: new backup codes are shown once, on the same page.
test("signed out with something to lose on the page: it stays, not busy", async () => {
  const { flow, first, replace } = await card({ count: 1 })
  const add = vi.spyOn(toast, "add").mockReturnValue("")
  const forget = staysFor(() => true)
  await owner.db.delete(sessions)
  flow.askToRemove(first().id)
  await flow.remove()
  expect(replace).not.toHaveBeenCalled()
  expect(flow.state().busy).toBe(false)
  await expect.poll(() => add.mock.calls.length).toBeGreaterThan(0)
  forget()
  add.mockRestore()
})

test("signed out meanwhile, whatever you press leads to the sign-in page", async () => {
  const { flow, first, replace } = await card({ count: 1 })
  await owner.db.delete(sessions)
  flow.askToRemove(first().id)
  await flow.remove()
  expect(replace).toHaveBeenCalledWith(
    "/sign-in?next=%2Fmore%2Fdevices&why=signed-out"
  )
})

test("too many tries: it says how long", async () => {
  const { flow, first } = await card({ count: 1 })
  vi.stubGlobal(
    "fetch",
    async () =>
      new Response("", { status: 429, headers: { "retry-after": "90" } })
  )
  flow.askToRemove(first().id)
  await flow.remove()
  expect(flow.state().said).toEqual({
    text: "Too many tries. Try again in 2 minutes.",
  })
})

describe("Refresh, or coming back to the page", () => {
  /** Long enough after the last list to ask for another. */
  const later = () =>
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + 66_000 })
  afterEach(() => void vi.useRealTimers())

  test("asks once a minute at most: the server counts", async () => {
    await card({ count: 1 })
    const asked = vi.spyOn(globalThis, "fetch")
    expect(await lookAgain()).toBe(true)
    expect(asked).not.toHaveBeenCalled()
    later()
    expect(await lookAgain()).toBe(true)
    expect(await lookAgain()).toBe(true)
    expect(asked).toHaveBeenCalledTimes(1)
  })

  test("a passkey that is gone isn't renamed any more", async () => {
    const { flow, first, names } = await card({ count: 2 })
    later()
    const { id } = first()
    const looked = lookAgain()
    flow.startRename(id)
    await owner.db.delete(passkeys).where(eq(passkeys.id, id))
    await looked
    expect(names()).toHaveLength(1)
    expect(flow.state()).toMatchObject({
      renaming: null,
      focus: { field: TITLE },
    })
  })

  test("one that didn't come is asked for again at once", async () => {
    const { names } = await card({ count: 1 })
    later()
    const works = globalThis.fetch
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("no answer")))
    expect(await lookAgain()).toBe(false)
    vi.stubGlobal("fetch", works)
    await owner.db.update(passkeys).set({ name: "Phone" })
    expect(await lookAgain()).toBe(true)
    expect(names()).toEqual(["Phone"])
  })

  test("the last one is gone when its name is saved: none is left", async () => {
    const { flow, first, rename, memory } = await card({ count: 1 })
    flow.startRename(first().id)
    await owner.db.delete(passkeys)
    await rename("Phone")
    expect(flow.state().passkeys).toEqual([])
    expect(memory.passkeyGone).toHaveBeenCalledOnce()
  })

  test("saving the name of one that is gone takes it off the list", async () => {
    const { flow, first, names, rename } = await card({ count: 2 })
    flow.startRename(first().id)
    await owner.db.delete(passkeys).where(eq(passkeys.id, first().id))
    await rename("Phone")
    expect(names()).toHaveLength(1)
    expect(flow.state()).toMatchObject({
      renaming: null,
      busy: false,
      said: { text: "That passkey is gone: another device removed it." },
    })
  })

  test("signed out meanwhile: it leaves, and blames no connection", async () => {
    const { flow, replace } = await card({ count: 1 })
    later()
    vi.stubGlobal("fetch", async () =>
      Response.json({ code: "UNAUTHORIZED" }, { status: 401 })
    )
    expect(await lookAgain()).toBe(true)
    expect(replace).toHaveBeenCalledOnce()
    expect(flow.state().failed).toBe(false)
  })

  test("shows what another device changed", async () => {
    const { names, first, happens } = await card({ count: 2 })
    const { id } = first()
    await owner.db.update(passkeys).set({ name: "Phone" })
    later()
    expect(await lookAgain()).toBe(true)
    expect(names()).toEqual(["Phone", "Phone"])
    await owner.db.delete(passkeys).where(ne(passkeys.id, id))
    later()
    happens("visibilitychange")
    await vi.waitUntil(() => names()?.length === 1)
  })

  test("that didn't come says so, and the list stays", async () => {
    const { flow, names } = await card({ count: 1 })
    later()
    vi.stubGlobal("fetch", () => Promise.reject(new TypeError("no answer")))
    expect(await lookAgain()).toBe(false)
    expect(names()).toHaveLength(1)
    expect(flow.state().failed).toBe(false)
  })

  test("leaves an open name and an open dialog alone", async () => {
    const { flow, first } = await card({ count: 1 })
    later()
    const asked = vi.spyOn(globalThis, "fetch")
    flow.startRename(first().id)
    expect(await lookAgain()).toBe(true)
    flow.stopRename()
    flow.askToRemove(first().id)
    expect(await lookAgain()).toBe(true)
    expect(asked).not.toHaveBeenCalled()
  })

  test("a late answer doesn't bring an old name back", async () => {
    const { flow, first, names, rename } = await card({ count: 1 })
    later()
    const looked = lookAgain()
    flow.startRename(first().id)
    await rename("Phone")
    await looked
    expect(names()).toEqual(["Phone"])
  })
})
