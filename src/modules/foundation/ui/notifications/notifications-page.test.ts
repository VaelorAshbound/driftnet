import { describe, expect, test, vi } from "vite-plus/test"
import { captureLogs } from "#test/support/logs.ts"
import {
  newBrowser,
  useNotificationsPage,
} from "#test/support/notifications-page.ts"
import { lookAgain } from "../page-watch.ts"
import { HERE, OTHERS, othersOf, removeId, undoId } from "./notifications-page"

const open = useNotificationsPage()

/** On in this browser. */
async function on(...others: Parameters<typeof open>) {
  const app = await open(...others)
  const logs = captureLogs()
  const shown = await app.show()
  await shown.turnOn()
  expect(shown.here()).toBe("on")
  return { ...app, ...shown, logs }
}

describe("this device", () => {
  test("off, on after one question, and off again", async () => {
    const { show, ours } = await open()
    const { here, said, turnOn, turnOff, browser, page } = await show()
    expect(here()).toBe("off")
    expect(browser.notification.requestPermission).not.toHaveBeenCalled()
    await turnOn()
    expect(here()).toBe("on")
    expect(said()).toBe("Notifications are on. Send a test to see one.")
    expect(page.state().focus).toEqual({ field: HERE })
    expect((await ours.push.get({})).devices).toMatchObject([
      { label: "Chrome on Android" },
    ])
    await turnOff()
    expect(here()).toBe("off")
    expect(browser.subscription()).toBeNull()
    expect((await ours.push.get({})).devices).toEqual([])
  })

  test("asks in the tap itself: later the browser wouldn't", async () => {
    const { show } = await open()
    const { page, browser, settled } = await show()
    page.on.turnOn()
    expect(browser.notification.requestPermission).toHaveBeenCalledOnce()
    // A second tap while it is at it does nothing.
    page.on.turnOn()
    await settled()
    expect(browser.notification.requestPermission).toHaveBeenCalledOnce()
  })

  test.each([
    ["denied", "blocked", ""],
    ["default", "off", "Nothing changed. Notifications are still off."],
  ] as const)("the answer was %s", async (answers, kind, text) => {
    const { show } = await open()
    const { here, said, turnOn } = await show(newBrowser("phone", { answers }))
    await turnOn()
    expect(here()).toBe(kind)
    expect(said()).toBe(text)
  })

  test("allowed again in the browser: seen on coming back", async () => {
    const { show } = await open()
    const browser = newBrowser("phone")
    browser.notification.permission = "denied"
    const { here, comeBack } = await show(browser)
    expect(here()).toBe("blocked")
    browser.notification.permission = "default"
    comeBack()
    await vi.waitUntil(() => here() === "off")
  })

  test("a browser that can't says so, the rest works", async () => {
    const { show } = await open("sent")
    const { here, page } = await show(newBrowser("old", { hasPush: false }))
    expect(here()).toBe("unsupported")
    expect(othersOf(page.state())).toHaveLength(1)
  })

  test("the browser or our server fails: it can be tried again", async () => {
    const { show, server } = await open()
    const { here, said, turnOn, browser } = await show()
    const { pushManager } = browser.registration
    vi.spyOn(pushManager, "subscribe").mockRejectedValueOnce(new Error("no"))
    await turnOn()
    expect(said()).toBe("That didn’t go through. Try again.")
    server.works = false
    await turnOn()
    expect(said()).toBe("That didn’t go through. Try again.")
    expect(here()).toBe("off")
    server.works = true
    await turnOn()
    expect(here()).toBe("on")
  })

  test("a push service that doesn't answer: try again", async () => {
    const { answerOf, test: sendTest, said, browser, page } = await on()
    answerOf(browser.subscription()?.endpoint ?? "", "no-answer")
    await sendTest()
    expect(said()).toBe("That didn’t go through. Try again.")
    expect(page.state().busy).toBe(false)
  })

  test("a test that arrives, and one that finds it gone", async () => {
    const { answerOf, test: sendTest, here, said, browser, turnOn } = await on()
    answerOf(browser.subscription()?.endpoint ?? "", "sent")
    await sendTest()
    expect(said()).toBe("Sent. It should arrive in a few seconds.")
    answerOf(browser.subscription()?.endpoint ?? "", "expired")
    await sendTest()
    expect(here()).toBe("stopped")
    // Its old subscription is dead: it needs another.
    const dead = browser.subscription()?.endpoint
    await turnOn()
    expect(here()).toBe("on")
    expect(browser.subscription()?.endpoint).not.toBe(dead)
  })

  test("removed on another device: it says that it stopped", async () => {
    const { ours, here, test: sendTest, comeBack } = await on()
    const [device] = (await ours.push.get({})).devices
    await ours.push.remove({ id: device?.id ?? "", isRemoved: true })
    await sendTest()
    expect(here()).toBe("stopped")
    comeBack()
    expect(await lookAgain()).toBe(true)
    expect(here()).toBe("stopped")
  })

  test("one made with another key is replaced", async () => {
    const { show } = await open()
    const browser = newBrowser("phone")
    browser.withOtherKey()
    const { here, turnOn } = await show(browser)
    expect(here()).toBe("off")
    await turnOn()
    expect(here()).toBe("on")
    expect(browser.subscription()?.endpoint).toMatch(/phone-2$/)
  })
})

describe("other devices", () => {
  test("Remove, and Undo in its place", async () => {
    const { show, ours } = await open("sent", "sent")
    captureLogs()
    const { page, mark, said } = await show()
    const [first] = othersOf(page.state())
    const id = first?.id ?? ""
    await mark("remove", id)
    expect(othersOf(page.state())).toMatchObject([
      { id, isRemoved: true },
      { isRemoved: false },
    ])
    expect(said()).toBe("Phone gets nothing any more.")
    expect(page.state().focus).toEqual({ field: undoId(id) })
    expect((await ours.push.get({})).devices).toHaveLength(1)
    // Refresh doesn't take Undo away.
    expect(await lookAgain()).toBe(true)
    expect(othersOf(page.state())).toHaveLength(2)

    await mark("undo", id)
    expect(said()).toBe("Phone gets notifications again.")
    expect(page.state().focus).toEqual({ field: removeId(id) })
    expect((await ours.push.get({})).devices).toHaveLength(2)
    expect(othersOf(page.state())).toMatchObject([{ id }, {}])
  })

  test.each(["the answer got lost", "another device was first"])(
    "undone already (%s): that isn't too late",
    async (how) => {
      const { show, ours, server } = await open("sent")
      captureLogs()
      const { page, mark, said } = await show()
      const id = othersOf(page.state())[0]?.id ?? ""
      await mark("remove", id)
      if (how === "the answer got lost") {
        server.loses = true
        await mark("undo", id)
      } else await ours.push.remove({ id, isRemoved: false })
      await mark("undo", id)
      expect(said()).toBe("Phone gets notifications again.")
      expect(othersOf(page.state())).toMatchObject([{ id, isRemoved: false }])
    }
  )

  test("undone, but nobody can say so now: Undo stays", async () => {
    const { show, api, server } = await open("sent")
    captureLogs()
    const { page, mark, said } = await show()
    const id = othersOf(page.state())[0]?.id ?? ""
    await mark("remove", id)
    await api((ours) => ours.push.remove({ id, isRemoved: false }))
    server.worksFor = 1
    await mark("undo", id)
    expect(said()).toBe("That didn’t go through. Try again.")
    expect(othersOf(page.state())).toMatchObject([{ id, isRemoved: true }])
  })

  test("too late to undo: the nightly clean-up was there", async () => {
    const { show, db } = await open("sent")
    captureLogs()
    const { page, mark, said } = await show()
    const id = othersOf(page.state())[0]?.id ?? ""
    await mark("remove", id)
    const { pushSubscriptions } = await import("../../schema.ts")
    await db.delete(pushSubscriptions)
    await mark("undo", id)
    expect(said()).toBe("It’s too late to undo that.")
    expect(othersOf(page.state())).toEqual([])
    expect(page.state().focus).toEqual({ field: OTHERS })
  })

  test("taken back on another device: it is on the list once", async () => {
    const { show, ours } = await open("sent")
    captureLogs()
    const { page, mark } = await show()
    const id = othersOf(page.state())[0]?.id ?? ""
    await mark("remove", id)
    await ours.push.remove({ id, isRemoved: false })
    await lookAgain()
    expect(othersOf(page.state())).toMatchObject([{ id, isRemoved: false }])
  })

  test("that didn't go through: it stays", async () => {
    const { show, server } = await open("sent")
    const { page, mark, said } = await show()
    server.works = false
    await mark("remove", othersOf(page.state())[0]?.id ?? "")
    expect(said()).toBe("That didn’t go through. Try again.")
    expect(othersOf(page.state())).toMatchObject([{ isRemoved: false }])
    await mark("remove", "unknown")
    expect(server.asked).toBe(2)
  })
})

describe("the page", () => {
  test("that didn't load can be asked for again", async () => {
    const app = await open()
    app.server.works = false
    const { page, here } = await app.show()
    expect(page.state().failed).toBe(true)
    expect(here()).toBe("loading")
    page.on.tryAgain()
    await vi.waitUntil(() => page.state().focus)
    app.server.works = true
    page.on.tryAgain()
    await vi.waitUntil(() => page.state().view)
    await vi.waitUntil(() => page.state().focus?.field === HERE)
  })

  test("what is there stays when Refresh gets no answer", async () => {
    const { show, server } = await open()
    const { page } = await show()
    server.works = false
    expect(await lookAgain()).toBe(false)
    expect(page.state()).toMatchObject({ failed: false, view: {} })
  })

  test("without a connection nothing starts", async () => {
    const { show, server } = await open("sent")
    const { page, connect, turnOn, flip, mark } = await show()
    connect(false)
    const before = server.asked
    await turnOn()
    flip("system", false)
    await mark("remove", othersOf(page.state())[0]?.id ?? "")
    expect(page.state().mutedKinds).toEqual([])
    expect(server.asked).toBeLessThanOrEqual(before + 1)
  })

  test.each(["load", "button", "switch"] as const)(
    "signed out meanwhile, found by a %s: to the sign-in page",
    async (how) => {
      const { server, replace, comeBack, test: sendTest, flip } = await on()
      server.signedIn = false
      if (how === "load") comeBack()
      if (how === "button") await sendTest()
      if (how === "switch") flip("system", false)
      await vi.waitFor(() =>
        expect(replace).toHaveBeenCalledWith(
          "/sign-in?next=%2Fmore%2Fnotifications&why=signed-out"
        )
      )
    }
  )

  test("an answer that comes after a tap doesn't undo it", async () => {
    const { show, server } = await open()
    captureLogs()
    const { page, flip } = await show()
    let go = () => {}
    server.holds = new Promise((resolve) => (go = resolve))
    const looked = lookAgain()
    await vi.waitUntil(() => server.asked === 2)
    flip("system", false)
    go()
    await looked
    expect(page.state().mutedKinds).toEqual(["system"])
    await vi.waitUntil(() => page.state().view?.version === 1)
  })
})
