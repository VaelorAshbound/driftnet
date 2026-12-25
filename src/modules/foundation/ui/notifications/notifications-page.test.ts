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
    [
      "denied",
      "blocked",
      "This browser blocks them. How to allow them is in this card.",
    ],
    ["default", "off", "Nothing changed. Notifications are still off."],
  ] as const)("the answer was %s", async (answers, kind, text) => {
    const { show } = await open()
    const { here, said, turnOn } = await show(newBrowser("phone", { answers }))
    await turnOn()
    expect(here()).toBe(kind)
    expect(said()).toBe(text)
  })

  test("refused, then allowed: it doesn't say blocked any more", async () => {
    const { show } = await open()
    const browser = newBrowser("phone", { answers: "denied" })
    const { here, said, turnOn, comeBack, page } = await show(browser)
    await turnOn()
    expect(said()).toContain("blocks")
    browser.notification.permission = "default"
    comeBack()
    await vi.waitUntil(() => here() === "off")
    expect(page.state().said).toBeNull()
  })

  test("a switch that went back meanwhile keeps its words", async () => {
    const { page, server, flip } = await on()
    let answer = () => {}
    const slow = new Promise<void>((resolve) => {
      answer = resolve
    })
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
    server.works = false
    flip("system", false)
    server.works = true
    server.before.set(server.asked + 1, slow)
    page.on.test()
    await vi.advanceTimersByTimeAsync(1000)
    expect(page.state()).toMatchObject({ busy: true, said: { card: "kinds" } })
    answer()
    vi.useRealTimers()
    await vi.waitUntil(() => !page.state().busy)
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

  test("one that takes a while says what it is at, a quick one doesn't", async () => {
    const { page, said, test: sendTest, browser, answerOf } = await on()
    const heard: string[] = []
    page.subscribe(() => heard.push(said() ?? ""))
    answerOf(browser.subscription()?.endpoint ?? "", "sent")
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
    page.on.test()
    vi.advanceTimersByTime(499)
    expect(said()).toBe("")
    vi.advanceTimersByTime(1)
    expect(said()).toBe("Sending…")
    vi.useRealTimers()
    await vi.waitUntil(() => !page.state().busy)
    heard.length = 0
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
    await sendTest()
    vi.advanceTimersByTime(1000)
    vi.useRealTimers()
    expect(heard).not.toContain("Sending…")
    expect(said()).toBe("Sent. It should arrive in a few seconds.")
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

describe("what to send", () => {
  test("a switch moves at once, and quick taps are all saved", async () => {
    const { show, ours } = await open()
    captureLogs()
    const { page, flip } = await show()
    flip("system", false)
    flip("drafts-ready", false)
    flip("system", true)
    expect(page.state().mutedKinds).toEqual(["drafts-ready"])
    await vi.waitFor(async () =>
      expect((await ours.push.get({})).mutedKinds).toEqual(["drafts-ready"])
    )
    await vi.waitUntil(() => page.state().view?.version === 2)
    expect(page.state().said).toBeNull()
  })

  test("another button while they are being saved", async () => {
    const { show, server, ours } = await open("sent")
    captureLogs()
    const { page, flip, mark, turnOn, here } = await show()
    const id = othersOf(page.state())[0]?.id ?? ""
    let go = () => {}
    server.holds = new Promise((resolve) => (go = resolve))
    flip("system", false)
    flip("drafts-ready", false)
    const removing = mark("remove", id)
    go()
    await removing
    await vi.waitUntil(() => page.state().view?.version === 2)
    expect(othersOf(page.state())).toMatchObject([{ id, isRemoved: true }])

    server.holds = new Promise((resolve) => (go = resolve))
    flip("reply-received", false)
    flip("payment-received", false)
    const turning = turnOn()
    go()
    await turning
    await vi.waitUntil(() => page.state().view?.version === 4)
    expect(here()).toBe("on")
    const all = ["system", "drafts-ready", "reply-received", "payment-received"]
    expect(page.state().mutedKinds.toSorted()).toEqual(all.toSorted())
    expect((await ours.push.get({})).mutedKinds.toSorted()).toEqual(
      all.toSorted()
    )
  })

  test("an answer from before the save doesn't turn it back", async () => {
    const { show, server } = await open()
    captureLogs()
    const { page, flip, turnOn } = await show()
    let save = () => {}
    let answer = () => {}
    server.before.set(2, new Promise((resolve) => (save = resolve)))
    server.after.set(4, new Promise((resolve) => (answer = resolve)))
    flip("system", false)
    const turning = turnOn()
    // Asked what there is, and read, while the switch is on its way.
    await vi.waitUntil(() => server.read === 3)
    save()
    await vi.waitUntil(() => page.state().view?.version === 1)
    answer()
    await turning
    expect(page.state().view?.version).toBe(1)
    expect(page.state().mutedKinds).toEqual(["system"])
  })

  // Which question is which: 1 is the page, 2 the switch, 3 this browser and
  // 4 what there is now.
  test("another device's choice, found while this one turns on", async () => {
    const { show, server, ours } = await open()
    captureLogs()
    const { page, flip, turnOn, here } = await show()
    await ours.push.setMuted({ mutedKinds: ["system"], expectedVersion: 0 })
    let subscribe = () => {}
    let answer = () => {}
    server.before.set(3, new Promise((resolve) => (subscribe = resolve)))
    server.after.set(4, new Promise((resolve) => (answer = resolve)))
    flip("drafts-ready", false)
    const turning = turnOn()
    await vi.waitUntil(() => server.asked === 4)
    subscribe()
    await vi.waitUntil(() => server.asked === 5)
    answer()
    await turning
    await vi.waitUntil(() => page.state().mutedKinds.includes("system"))
    expect(here()).toBe("on")
    expect(page.state().mutedKinds).toEqual(["system"])
    expect((await ours.push.get({})).mutedKinds).toEqual(["system"])
  })

  test.each([1, 2])(
    "another device saves after the first of %i taps: it isn't lost",
    async (taps) => {
      const { show, server, ours } = await open()
      captureLogs()
      const { page, flip, turnOn } = await show()
      let ask = () => {}
      let save = () => {}
      server.after.set(2, new Promise((resolve) => (save = resolve)))
      server.before.set(4, new Promise((resolve) => (ask = resolve)))
      flip("system", false)
      if (taps === 2) flip("drafts-ready", false)
      const turning = turnOn()
      await vi.waitUntil(() => server.asked === 4)
      const theirs = { mutedKinds: ["payment-received" as const] }
      await ours.push.setMuted({ ...theirs, expectedVersion: 1 })
      // The answer about what there is comes first, or last.
      for (const go of taps === 2 ? [ask, save] : [save, ask]) {
        go()
        await new Promise((resolve) => setTimeout(resolve, 100))
      }
      await turning
      await vi.waitUntil(
        () => page.state().mutedKinds.join() === "payment-received"
      )
      expect(await ours.push.get({})).toMatchObject(theirs)
    }
  )

  test("another device's choice, and a tap taken back meanwhile", async () => {
    const { show, server, ours } = await open()
    captureLogs()
    const { page, flip, said } = await show()
    await ours.push.setMuted({ mutedKinds: ["system"], expectedVersion: 0 })
    let answer = () => {}
    server.after.set(3, new Promise((resolve) => (answer = resolve)))
    flip("drafts-ready", false)
    await vi.waitUntil(() => server.asked === 3)
    flip("drafts-ready", true)
    answer()
    await vi.waitUntil(said)
    expect(page.state().mutedKinds).toEqual(["system"])
    expect(page.state().view?.version).toBe(1)
  })

  test("removed while a conflict is looked at: it stays removed", async () => {
    const { show, server, ours } = await open("sent")
    captureLogs()
    const { page, flip, mark } = await show()
    const id = othersOf(page.state())[0]?.id ?? ""
    await ours.push.setMuted({ mutedKinds: ["system"], expectedVersion: 0 })
    let remove = () => {}
    let answer = () => {}
    server.before.set(4, new Promise((resolve) => (remove = resolve)))
    server.after.set(5, new Promise((resolve) => (answer = resolve)))
    // 3 is what there is, late because of the tap on Remove: asked again as 5.
    server.after.set(
      3,
      vi.waitUntil(() => server.asked === 4).then(() => {})
    )
    flip("drafts-ready", false)
    await vi.waitUntil(() => server.asked === 3)
    const removing = mark("remove", id)
    // The list is read, then the device removed; the list arrives last.
    await vi.waitUntil(() => server.asked === 5 && server.read === 3)
    remove()
    await removing
    answer()
    await vi.waitUntil(() => page.state().mutedKinds.includes("system"))
    expect(othersOf(page.state())).toMatchObject([{ id, isRemoved: true }])
  })

  test("a conflict, and then signed out: it stops asking", async () => {
    const { show, server, ours } = await open()
    captureLogs()
    const { flip, replace } = await show()
    await ours.push.setMuted({ mutedKinds: ["system"], expectedVersion: 0 })
    let answer = () => {}
    server.before.set(3, new Promise((resolve) => (answer = resolve)))
    flip("drafts-ready", false)
    await vi.waitUntil(() => server.asked === 3)
    server.signedIn = false
    answer()
    await vi.waitUntil(() => replace.mock.calls.length > 0)
    const { asked } = server
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(server.asked).toBeLessThanOrEqual(asked + 1)
  })

  test("a conflict, and then no answer: the switch goes back", async () => {
    const { show, server, ours } = await open()
    captureLogs()
    const { page, flip, said } = await show()
    await ours.push.setMuted({ mutedKinds: ["system"], expectedVersion: 0 })
    server.worksFor = 1
    flip("drafts-ready", false)
    await vi.waitUntil(said)
    expect(said()).toBe("That didn’t go through. Try again.")
    expect(page.state().said?.now).toBe("“Drafts to approve” is on again.")
    expect(page.state().mutedKinds).toEqual([])
  })

  test("changed on another device: you see the newest", async () => {
    const { show, ours } = await open()
    captureLogs()
    const { page, flip, said } = await show()
    await ours.push.setMuted({ mutedKinds: ["system"], expectedVersion: 0 })
    flip("drafts-ready", false)
    await vi.waitUntil(said)
    expect(said()).toBe(
      "These changed on another device. You’re seeing the newest."
    )
    expect(page.state().said?.now).toBe(
      "“Drafts to approve” is on now. “Driftnet itself” is off now."
    )
    expect(page.state().mutedKinds).toEqual(["system"])
  })

  test("saved, but the answer got lost: once more is no conflict", async () => {
    const { show, server } = await open()
    captureLogs()
    const { page, flip, said } = await show()
    server.loses = true
    flip("system", false)
    await vi.waitUntil(said)
    expect(page.state().mutedKinds).toEqual([])
    flip("system", false)
    await vi.waitUntil(() => page.state().view?.version === 1)
    expect(page.state().mutedKinds).toEqual(["system"])
    expect(page.state().said).toBeNull()
  })

  test("not saved: the switch goes back, and it says so", async () => {
    const { show, server } = await open()
    const { page, flip, said } = await show()
    server.works = false
    flip("system", false)
    await vi.waitUntil(said)
    expect(said()).toBe("That didn’t go through. Try again.")
    expect(page.state().said?.now).toBe("“Driftnet itself” is on again.")
    expect(page.state().mutedKinds).toEqual([])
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
