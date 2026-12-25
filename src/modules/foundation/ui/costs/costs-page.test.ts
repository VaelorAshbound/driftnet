import { describe, expect, test, vi } from "vite-plus/test"
import { useCostsPage } from "#test/support/costs-page.ts"
import { CAP, CAP_CHANGED, CAP_FIELD, EDIT, TRY_AGAIN } from "./costs-page.ts"

const open = useCostsPage()

/** A cap of $60, and the form open. */
async function editing() {
  const costs = await open()
  await costs.ours.spend.setCap({ capCents: 6000, expectedVersion: 0 })
  await costs.start()
  costs.page.on.edit()
  return costs
}
const elsewhere = (
  { ours }: Awaited<ReturnType<typeof editing>>,
  capCents: number
) => ours.spend.setCap({ capCents, expectedVersion: 1 })

describe("setting the cap", () => {
  test("the first one: from an empty field to a cap", async () => {
    const { page, start, type, save } = await open()
    await start()
    page.on.edit()
    expect(page.state().form).toMatchObject({ text: "", version: 0 })
    expect(page.state().focus).toEqual({ field: CAP_FIELD })
    type("$75")
    await save()
    expect(page.state()).toMatchObject({
      form: null,
      said: "Cap saved: $75 a month.",
      focus: { field: EDIT },
      view: { capCents: 7500, version: 1 },
    })
  })

  test("what is no amount, or too much, is said at the field", async () => {
    const { page, type, save, server } = await editing()
    const asked = server.asked
    expect(page.state().form?.text).toBe("60")
    type("sixty")
    expect(page.state().form?.error).toBe("")
    await save()
    expect(page.state().form?.error).toBe(
      "Enter an amount in dollars, like 60."
    )
    expect(page.state().focus).toEqual({ field: CAP_FIELD })
    // From then on as you type.
    type("1001")
    expect(page.state().form?.error).toBe("Up to $1,000 a month.")
    type("1,000")
    expect(page.state().form?.error).toBe("")
    expect(server.asked).toBe(asked)
    await save()
    expect(page.state().view?.capCents).toBe(100_000)
  })

  test("a changed amount is something to lose, the cap as it is isn't", async () => {
    const { page, type } = await editing()
    expect(page.hasTyped()).toBe(false)
    type("75")
    expect(page.hasTyped()).toBe(true)
    page.on.cancel()
    expect(page.hasTyped()).toBe(false)
  })

  test("an error is said aloud only when the focus is there already", async () => {
    const { page, type, save, at } = await editing()
    type("sixty")
    await save()
    expect(page.state().form?.aloud).toBe(0)
    at.field = CAP_FIELD
    await save()
    const first = page.state().form?.aloud ?? 0
    expect(first).toBeGreaterThan(0)
    await save()
    expect(page.state().form?.aloud).toBeGreaterThan(first)
    // As you type it isn't said at each key.
    type("sixt")
    expect(page.state().form?.aloud).toBe(0)
  })

  test("a save that fails doesn't call the amount wrong", async () => {
    const { page, type, save, server } = await editing()
    type("1001")
    await save()
    expect(page.state().form?.isWrong).toBe(true)
    type("75")
    expect(page.state().form?.isWrong).toBe(false)
    server.works = false
    await save()
    expect(page.state().form).toMatchObject({
      error: "It wasn’t saved. Try again.",
      isWrong: false,
    })
  })

  test("Enter without a connection says why nothing happens", async () => {
    const { page, connect, server } = await editing()
    page.on.key({ key: "Enter" })
    expect(page.state().form?.error).toBe("")
    connect(false)
    const { asked } = server
    page.on.key({ key: "7" })
    expect(page.state().form?.error).toBe("")
    page.on.key({ key: "Enter" })
    expect(page.state().form).toMatchObject({
      error: "Saving needs a connection.",
      isWrong: false,
    })
    expect(server.asked).toBe(asked)
    connect(true)
    expect(page.state().form?.error).toBe("")
  })

  test("Enter while it saves, just when the connection goes", async () => {
    const { page, connect, settled } = await editing()
    page.on.submit({ preventDefault: () => {} })
    connect(false)
    page.on.key({ key: "Enter" })
    expect(page.state()).toMatchObject({ busy: true, form: { error: "" } })
    await settled()
  })

  test("$0 turns AI off, and says so", async () => {
    const { page, type, save } = await editing()
    type("0")
    await save()
    expect(page.state().said).toBe("Cap saved: $0. AI is off.")
  })

  test("Cancel changes nothing", async () => {
    const { page, type, server } = await editing()
    const asked = server.asked
    type("80")
    page.on.cancel()
    expect(page.state()).toMatchObject({ form: null, focus: { field: EDIT } })
    expect(server.asked).toBe(asked)
    // Nothing is open: a late key or tap does nothing.
    type("90")
    page.on.useTheirs()
    expect(page.state().form).toBeNull()
  })

  test("one tap is one save, whatever else is tapped meanwhile", async () => {
    const { page, type, save, server } = await editing()
    const asked = server.asked
    type("80")
    const go = hold(server)
    const saving = save()
    page.on.submit({ preventDefault: () => undefined })
    type("90")
    page.on.cancel()
    page.on.edit()
    page.on.pick({ currentTarget: { value: "2026-11" } })
    expect(page.state().form?.text).toBe("80")
    go()
    await saving
    expect(server.asked).toBe(asked + 1)
    expect(page.state().view?.capCents).toBe(8000)
  })

  test("it didn't go through: what you typed stays", async () => {
    const { page, type, save, server } = await editing()
    type("80")
    server.works = false
    await save()
    expect(page.state().form).toMatchObject({
      text: "80",
      error: "It wasn’t saved. Try again.",
    })
    server.works = true
    server.refuses = { kind: "limited", seconds: 90 }
    await save()
    expect(page.state().form?.error).toBe(
      "Too many tries. Try again in 2 minutes."
    )
  })

  test("without a connection nothing is sent", async () => {
    const { page, type, save, server, connect } = await editing()
    type("80")
    connect(false)
    const asked = server.asked
    await save()
    page.on.cancel()
    page.on.edit()
    expect(page.state()).toMatchObject({ offline: true, form: null })
    expect(server.asked).toBe(asked)
  })
})

describe("the cap changed on another device", () => {
  test("yours isn't saved over it before you say so", async () => {
    const costs = await editing()
    const { page, type, save, ours } = costs
    await elsewhere(costs, 8000)
    type("75")
    await save()
    expect(page.state()).toMatchObject({
      form: { text: "75", theirs: { capCents: 8000, version: 2 } },
      view: { capCents: 8000 },
      focus: { field: CAP_CHANGED },
    })
    await save()
    expect(page.state()).toMatchObject({
      form: null,
      said: "Cap saved: $75 a month.",
    })
    expect(await ours.spend.summary({})).toMatchObject({ capCents: 7500 })
  })

  test("also when this one saw it, with the form open", async () => {
    const costs = await editing()
    const { page, type, save, comeBack } = costs
    await elsewhere(costs, 8000)
    comeBack()
    await vi.waitUntil(() => page.state().view?.capCents === 8000)
    type("75")
    await save()
    expect(page.state().form?.theirs?.capCents).toBe(8000)
  })

  test("Use theirs", async () => {
    const costs = await editing()
    const { page, type, save, ours } = costs
    await elsewhere(costs, 8000)
    type("75")
    await save()
    page.on.useTheirs()
    expect(page.state()).toMatchObject({
      form: null,
      said: "The cap is $80, as on your other device.",
    })
    expect(await ours.spend.summary({})).toMatchObject({ capCents: 8000 })
  })

  test("the other device was this one, whose answer was lost", async () => {
    const { page, type, save, server } = await editing()
    type("75")
    server.loses = true
    await save()
    expect(page.state().form?.error).toBe("It wasn’t saved. Try again.")
    // Whoever gives up now sees what our server has.
    await vi.waitUntil(() => page.state().view?.capCents === 7500)
    await save()
    expect(page.state().said).toBe("Cap saved: $75 a month.")
  })

  test("and theirs doesn't come", async () => {
    const costs = await editing()
    const { page, type, save, server } = costs
    await elsewhere(costs, 8000)
    type("75")
    server.worksFor = 1
    await save()
    expect(page.state().form).toMatchObject({
      error:
        "The cap changed on another device, and that didn’t load. Try again.",
      theirs: null,
    })
  })
})

describe("what there is to show", () => {
  test("a load that failed is reported, and can be tried again", async () => {
    const { page, start, report, server } = await open({ works: false })
    await start()
    expect(page.state()).toMatchObject({ failed: true, view: null })
    expect(report).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        kind: "boundary",
        message: "Error: Costs didn't load (failed)",
        route: "/more/costs",
        routeId: "/_app/more/costs",
      })
    )
    page.on.tryAgain()
    await vi.waitUntil(() => page.state().focus)
    expect(page.state().focus).toEqual({ field: TRY_AGAIN })
    server.works = true
    page.on.tryAgain()
    await vi.waitUntil(() => page.state().view)
    await vi.waitUntil(() => page.state().focus?.field === CAP)
    expect(page.state().failed).toBe(false)
  })

  test("without a connection that is no error of ours", async () => {
    const { page, start, report } = await open({ works: false, onLine: false })
    await start()
    expect(page.state()).toMatchObject({ failed: true, offline: true })
    expect(report).not.toHaveBeenCalled()
  })

  test("what is there stays when nothing new comes", async () => {
    const { page, comeBack, server, report } = await editing()
    server.works = false
    const asked = server.asked
    comeBack()
    await vi.waitUntil(() => server.asked > asked)
    await Promise.resolve()
    expect(page.state()).toMatchObject({ failed: false })
    expect(page.state().view?.capCents).toBe(6000)
    expect(report).not.toHaveBeenCalled()
  })

  test("nobody is signed in any more: to the sign-in page", async () => {
    const { page, type, save, server, replace, comeBack } = await editing()
    server.signedIn = false
    type("80")
    await save()
    expect(page.state().view?.capCents).toBe(6000)
    expect(replace).toHaveBeenCalledOnce()
    comeBack()
    await vi.waitUntil(() => replace.mock.calls.length === 2)
    expect(String(replace.mock.calls[0]?.[0])).toContain("sign-in")
  })
})

/** From here on answers wait, until the returned function is called. */
function hold(server: { holds: Promise<void> }) {
  let go = () => {}
  server.holds = new Promise((resolve) => (go = resolve))
  return () => go()
}

describe("another month", () => {
  const NOVEMBER = new Date("2026-11-20T00:00:00Z")
  async function twoMonths() {
    vi.useFakeTimers({
      toFake: ["Date"],
      now: new Date("2026-12-15T12:00:00Z"),
    })
    const costs = await open()
    await costs.spend(100)
    await costs.spend(700, NOVEMBER)
    await costs.start()
    return costs
  }

  test("is picked, and this one again", async () => {
    const { page, pick } = await twoMonths()
    page.on.edit()
    pick("2026-11")
    expect(page.state()).toMatchObject({
      picked: { month: "2026-11", is: "loading" },
      form: null,
    })
    await vi.waitUntil(() => page.state().view?.month === "2026-11")
    expect(page.state().view?.spentCents).toBe(700)
    expect(page.state().picked?.is).toBe("shown")
    pick("2026-12")
    await vi.waitUntil(() => page.state().view?.month === "2026-12")
    expect(page.state().picked).toEqual({ month: "2026-12", is: "shown" })
  })

  test("doesn't come: the one before stays, and it says so", async () => {
    const { page, pick, server } = await twoMonths()
    server.works = false
    pick("2026-11")
    await vi.waitUntil(() => page.state().picked?.is === "failed")
    expect(page.state()).toMatchObject({
      picked: { month: "2026-11" },
      view: { month: "2026-12" },
    })
  })

  test("the last one picked counts, whichever comes first", async () => {
    const { page, pick, server } = await twoMonths()
    const go = hold(server)
    pick("2026-11")
    server.holds = Promise.resolve()
    pick("2026-12")
    await vi.waitUntil(() => server.asked >= 3)
    go()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(page.state()).toMatchObject({
      picked: { month: "2026-12", is: "shown" },
      view: { month: "2026-12" },
    })
  })

  test("on its way when you come back, and then it fails", async () => {
    const { page, pick, comeBack, server } = await twoMonths()
    const go = hold(server)
    pick("2026-11")
    server.holds = Promise.resolve()
    server.works = false
    comeBack()
    await vi.waitUntil(() => page.state().picked?.is === "failed")
    go()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(page.state()).toMatchObject({
      picked: { month: "2026-11", is: "failed" },
      view: { month: "2026-12" },
    })
  })

  test("on its way when you change the cap: this month stays", async () => {
    const { page, pick, type, save, server } = await twoMonths()
    const go = hold(server)
    pick("2026-11")
    page.on.edit()
    expect(page.state().picked).toBeNull()
    go()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(page.state().form).not.toBeNull()
    server.holds = Promise.resolve()
    type("50")
    await save()
    expect(page.state()).toMatchObject({
      picked: null,
      view: { month: "2026-12", capCents: 5000 },
    })
  })

  test("what was said about a month is over with the next load", async () => {
    const { page, pick, comeBack, server } = await twoMonths()
    server.works = false
    pick("2026-11")
    await vi.waitUntil(() => page.state().picked?.is === "failed")
    server.works = true
    comeBack()
    await vi.waitUntil(() => page.state().picked === null)
    expect(page.state().view?.month).toBe("2026-12")
  })

  test("the month turns while the page is open: the new one", async () => {
    const { page, comeBack } = await twoMonths()
    vi.setSystemTime("2027-01-01T00:01:00Z")
    comeBack()
    await vi.waitUntil(() => page.state().view?.month === "2027-01")
    expect(page.state().view?.months[1]).toBe("2026-12")
  })
})
