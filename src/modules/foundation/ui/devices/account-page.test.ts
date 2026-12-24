import { eq } from "drizzle-orm"
import { describe, expect, test, vi } from "vite-plus/test"
import { useAccountPage } from "#test/support/account-page.ts"
import { passkeys, sessions, verifications } from "../../schema.ts"
import { newCookie } from "../cookie-turn.ts"
import {
  DEVICES_TITLE,
  devicesActions,
  HERE,
  lastActive,
  OTHERS,
  TRY_AGAIN,
} from "./devices.ts"

// DN-19: what the page shows, and its devices.
const { owner, mine, open: openPage, another, signedIn, age } = useAccountPage()
const open = async (how?: Parameters<typeof openPage>[0]) => {
  const opened = await openPage(how)
  return { ...opened, ...devicesActions(opened.page) }
}

describe("what the page shows", () => {
  test("comes at once, and again when you come back", async () => {
    const { page, comeBack } = await open()
    expect(page.state().account).toMatchObject({
      email: "owner@example.com",
      backupCodesLeft: 10,
      emailChange: null,
    })
    expect(page.state().devices).toMatchObject([{ isCurrent: true }])
    await owner.db.delete(verifications)
    await another()
    comeBack()
    await vi.waitFor(() => expect(page.state().devices).toHaveLength(2))
  })

  test("comes again after a new sign-in in another card", async () => {
    const { page } = await open()
    await owner.db.delete(verifications)
    await another()
    await newCookie(async () => {})
    await vi.waitFor(() => expect(page.state().devices).toHaveLength(2))
  })

  test("without a connection it waits for one", async () => {
    const { page, connect } = await open({ onLine: false })
    expect(page.state()).toMatchObject({ offline: true, account: null })
    connect(true)
    await vi.waitFor(() => expect(page.state().account).not.toBeNull())
    expect(page.state().offline).toBe(false)
  })

  test("that didn't come can be asked for again; what is there stays", async () => {
    const { page } = await open()
    const works = globalThis.fetch
    const broken = async () => new Response("", { status: 500 })
    vi.stubGlobal("fetch", broken)
    await page.load()
    expect(page.state().failed).toBe(false)
    page.set({ account: null, devices: null })
    await page.load()
    expect(page.state().failed).toBe(true)
    vi.stubGlobal("fetch", works)
    await page.load()
    expect(page.state().failed).toBe(false)
    expect(page.state().account).not.toBeNull()
  })

  test("signed out from elsewhere: to the sign-in page", async () => {
    const { page, replace } = await open()
    await owner.db.delete(sessions)
    await page.load()
    expect(replace).toHaveBeenCalledWith(
      "/sign-in?next=%2Fmore%2Fdevices&why=signed-out"
    )
  })
})

describe("signing one device out", () => {
  test("takes it off the list, and nothing else", async () => {
    const { page, other, onSignOut, logs } = await open({ others: 2 })
    const id = other()
    const going = onSignOut({ currentTarget: { value: id } })
    expect(page.state().busy).toBe(id)
    await going
    expect(page.state()).toMatchObject({
      busy: null,
      said: { card: "devices" },
      focus: { field: DEVICES_TITLE },
    })
    expect(page.state().said?.text).toMatch(/ is signed out\.$/)
    expect(page.state().devices).toHaveLength(2)
    expect(await signedIn()).toBe(2)
    logs.expectLogged("foundation.session.revoked", { which: "one" })
  })

  test("one that was already: said in its row, not as an error", async () => {
    const { page, other, signOut } = await open({ others: 1 })
    const id = other()
    await owner.db.delete(sessions).where(eq(sessions.id, id))
    await signOut(id)
    expect(page.state().gone).toEqual([id])
  })

  test("this one goes to the sign-in page", async () => {
    const { signOutHere, replace, page } = await open()
    const going = signOutHere()
    expect(page.state().busy).toBe(HERE)
    await going
    expect(replace).toHaveBeenCalledExactlyOnceWith("/sign-in")
    expect(await signedIn()).toBe(0)
  })

  test("a no is said, and it can be tried again", async () => {
    const { page, signOutHere, replace } = await open()
    vi.stubGlobal(
      "fetch",
      async () =>
        new Response("", { status: 429, headers: { "retry-after": "90" } })
    )
    await signOutHere()
    expect(replace).not.toHaveBeenCalled()
    expect(page.state()).toMatchObject({
      busy: null,
      said: { text: "Too many tries. Try again in 2 minutes." },
    })
  })
})

describe("signing all others out", () => {
  test("just signed in: at once", async () => {
    const { page, signOutOthers } = await open({ others: 2 })
    const going = signOutOthers()
    expect(page.state().busy).toBe(OTHERS)
    await going
    expect(page.state()).toMatchObject({
      devices: [{ isCurrent: true }],
      said: { text: "All other devices are signed out." },
    })
    expect(await signedIn()).toBe(1)
  })

  test("a while ago: shows that it's you first, with the passkey", async () => {
    const { page, signOutOthers } = await open({ others: 2, passkey: true })
    await age(16)
    const before = page.state().devices?.[0]?.sessionId
    const seen: unknown[] = []
    page.subscribe(() => seen.push(page.state().confirming))
    await signOutOthers()
    expect(seen).toContainEqual({ answered: false })
    expect(seen).toContainEqual({ answered: true })
    expect(page.state()).toMatchObject({ confirming: null, busy: null })
    expect(await signedIn()).toBe(1)
    // This device has a new sign-in, and the list knows.
    await vi.waitFor(() => {
      const now = page.state().devices
      expect(now).toHaveLength(1)
      expect(now?.[0]?.sessionId).not.toBe(before)
    })
  })

  test("a while ago, no passkey here: only the sign-in page can", async () => {
    const { page, signOutOthers } = await open({ others: 1 })
    await age(16)
    await signOutOthers()
    expect(mine.get).not.toHaveBeenCalled()
    expect(page.state()).toMatchObject({ busy: null, said: { again: true } })
    expect(await signedIn()).toBe(2)
  })

  test("Cancel changes nothing, until the device has answered", async () => {
    const { page, signOutOthers } = await open({ others: 1, passkey: true })
    await age(16)
    mine.get.mockImplementation(
      ({ signal }) =>
        new Promise((_, reject) => {
          signal.addEventListener("abort", () =>
            reject(Object.assign(new Error("no"), { name: "AbortError" }))
          )
        })
    )
    const going = signOutOthers()
    await vi.waitFor(() => expect(mine.get).toHaveBeenCalledOnce())
    page.set({ confirming: { answered: true } })
    page.cancel()
    expect(mine.get.mock.lastCall?.[0].signal.aborted).toBe(false)
    page.set({ confirming: { answered: false } })
    page.cancel()
    await going
    expect(page.state()).toMatchObject({
      confirming: null,
      busy: null,
      said: { again: true },
    })
    expect(await signedIn()).toBe(2)
  })
})

test("signed out meanwhile: to the sign-in page, and nothing is said", async () => {
  const { page, signOutOthers, replace } = await open({ others: 1 })
  await owner.db.delete(sessions)
  await signOutOthers()
  expect(replace).toHaveBeenCalledWith(
    "/sign-in?next=%2Fmore%2Fdevices&why=signed-out"
  )
  expect(page.state()).toMatchObject({ busy: null, said: null })
})

test("a dialog that closes leaves the focus where it is wanted, or back", async () => {
  const { page } = await open()
  const title = {}
  vi.stubGlobal("document", {
    getElementById: (id: string) => (id === DEVICES_TITLE ? title : null),
  })
  expect(page.afterDialog()).toBe(true)
  page.set({ focus: { field: DEVICES_TITLE } })
  expect(page.afterDialog()).toBe(title)
})

test("Cancel doesn't wait for the challenge", async () => {
  const { page, signOutOthers } = await open({ others: 1, passkey: true })
  await age(16)
  const works = globalThis.fetch
  let arrive = () => {}
  vi.stubGlobal("fetch", async (to: string | Request, init: RequestInit) => {
    if (typeof to === "string" && to.includes("authenticate-options"))
      await new Promise<void>((resolve) => (arrive = resolve))
    return works(to, init)
  })
  const going = signOutOthers()
  await vi.waitFor(() => expect(page.state().confirming).not.toBeNull())
  page.cancel()
  await going
  expect(page.state()).toMatchObject({ confirming: null, busy: null })
  // When it comes after all, the device isn't asked.
  arrive()
  await new Promise((resolve) => setTimeout(resolve, 50))
  expect(mine.get).not.toHaveBeenCalled()
})

test("a passkey Driftnet doesn't have isn't asked for again", async () => {
  const { page, signOutOthers, memory } = await open({
    others: 1,
    passkey: true,
  })
  await age(16)
  await owner.db.delete(passkeys)
  await signOutOthers()
  expect(memory.passkeyGone).toHaveBeenCalledOnce()
  expect(page.state()).toMatchObject({ busy: null, said: { again: true } })
})

test("trying again puts the focus on the first card, or back", async () => {
  const { page, tryAgain } = await open()
  page.set({ account: null, failed: true })
  const works = globalThis.fetch
  vi.stubGlobal("fetch", async () => new Response("", { status: 500 }))
  await tryAgain()
  expect(page.state()).toMatchObject({
    failed: true,
    focus: { field: TRY_AGAIN },
  })
  vi.stubGlobal("fetch", works)
  await tryAgain()
  expect(page.state()).toMatchObject({
    failed: false,
    focus: { field: DEVICES_TITLE },
  })
  expect(page.state().account).not.toBeNull()
})

describe("one thing at a time", () => {
  test("what it was still waiting for is asked for again", async () => {
    const { page, other, signOut } = await open({ others: 1 })
    const id = other()
    page.set({ account: null })
    void page.load()
    await signOut(id)
    await vi.waitFor(() => expect(page.state().account).not.toBeNull())
    expect(page.state().devices).toHaveLength(1)
  })

  test("nothing starts beside another, nor without a connection", async () => {
    const { page, other, signOut, signOutHere, connect } = await open({
      others: 1,
    })
    const going = signOut(other())
    const during = page.state()
    await signOutHere()
    expect(page.state()).toBe(during)
    await going
    connect(false)
    await signOutHere()
    expect(await signedIn()).toBe(1)
  })

  test("a list from before it doesn't bring a device back", async () => {
    const { page, other, signOut } = await open({ others: 1 })
    const works = globalThis.fetch
    const held: (() => void)[] = []
    vi.stubGlobal("fetch", async (to: Request, init: RequestInit) => {
      const answer = await works(to, init)
      if (to.url?.includes("session/list"))
        await new Promise<void>((resolve) => held.push(resolve))
      return answer
    })
    const late = page.load()
    await signOut(other())
    // This one, and the one that is asked for after it.
    await vi.waitUntil(() => held.length === 2)
    held[0]?.()
    await late
    expect(page.state().devices).toHaveLength(1)
    held[1]?.()
  })
})

test("a device was active today, yesterday, or on a date", () => {
  const now = new Date(2026, 11, 24, 0, 30).getTime()
  expect(lastActive(new Date(2026, 11, 24, 0, 5), now)).toBe("Active today")
  expect(lastActive(new Date(2026, 11, 23, 9), now)).toBe("Active yesterday")
  expect(lastActive(new Date(2026, 2, 2), now)).toBe("Last active 2 Mar 2026")
})
