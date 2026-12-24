import { describe, expect, test, vi } from "vite-plus/test"
import { useSettingsPages } from "#test/support/settings-page.ts"
import {
  CONFLICT,
  focusInvalid,
  idOf,
  type SectionPage,
  sectionPage,
  STATUS,
} from "./section-page.ts"
import { linesOf, settingsListPage, TRY_AGAIN } from "./settings-list-page.ts"

// DN-22: what a section's page does. How it looks: the browser tests.
const open = useSettingsPages()
const errorsOf = ({ form }: Pick<SectionPage, "form">) =>
  Object.entries(form.getAllErrors().fields)
    .filter(([, { errors }]) => errors.length > 0)
    .map(([field]) => field)
    .toSorted()

/** An Identity that was saved once, open on this device. */
async function saved() {
  const all = await open()
  const here = all.device()
  const { page, type, ...shown } = await here.section("identity")
  type("publicName", "Vaelor Ashbound")
  type("brand", "RuntimeDrift")
  await page.save()
  return { ...all, ...shown, page, type, list: here.list }
}

describe("saving", () => {
  test("says so, keeps the page, and the next Save goes on from there", async () => {
    const { page, type, ours } = await saved()
    expect(page.state()).toMatchObject({
      said: { text: "Saved", isError: false },
      focus: { field: STATUS },
      busy: false,
    })
    expect(page.isDirty()).toBe(false)
    type("brand", " RuntimeDrift Studio ")
    expect(page.isDirty()).toBe(true)
    await page.save()
    const { identity } = await ours.settings.get()
    expect(identity).toMatchObject({
      version: 2,
      value: { brand: "RuntimeDrift Studio" },
    })
    // As it is stored, without the spaces.
    expect(page.form.state.values.fields.brand).toBe("RuntimeDrift Studio")
  })

  test("first says what to change, and then follows the typing", async () => {
    const { device, server } = await open()
    const { page, type } = await device().section("identity")
    type("portfolioUrl", "runtimedrift")
    expect(errorsOf(page)).toEqual([])
    const { asked } = server
    await page.save()
    expect(server.asked).toBe(asked)
    expect(page.state().invalid).toBe(1)
    expect(errorsOf(page)).toEqual([
      "fields.brand",
      "fields.portfolioUrl",
      "fields.publicName",
    ])
    type("brand", "RuntimeDrift")
    expect(errorsOf(page)).toEqual(["fields.portfolioUrl", "fields.publicName"])
    await page.save()
    expect(page.state().invalid).toBe(2)
    type("publicName", "Vaelor")
    type("portfolioUrl", "")
    await page.save()
    expect(page.state().said?.text).toBe("Saved")
    // The next messages wait for the next Save.
    type("brand", "")
    expect(errorsOf(page)).toEqual([])
  })

  test("once at a time, and not without a connection", async () => {
    const { page, type, connect, server } = await saved()
    type("brand", "Drift")
    connect(false)
    const { asked } = server
    await page.save()
    expect(server.asked).toBe(asked)
    expect(page.isDirty()).toBe(true)
    // It is back: what is typed is not replaced.
    connect(true)
    await Promise.all([page.save(), page.save()])
    expect(server.asked).toBe(asked + 1)
    expect(page.state().said?.text).toBe("Saved")
  })

  test("that didn't come through keeps what is typed", async () => {
    const { page, type, server } = await saved()
    type("brand", "Drift")
    server.works = false
    await page.save()
    expect(page.state()).toMatchObject({
      busy: false,
      said: { text: "It wasn’t saved. Try again.", isError: true },
      focus: { field: STATUS },
    })
    expect(page.isDirty()).toBe(true)
    server.works = true
    await page.save()
    expect(page.state().said?.text).toBe("Saved")
  })

  test("whose answer was lost isn't somebody else's change", async () => {
    const { page, type, server, ours } = await saved()
    type("brand", "Drift")
    server.loses = true
    await page.save()
    expect(page.state().said?.isError).toBe(true)
    await page.save()
    expect(page.state()).toMatchObject({
      conflict: null,
      said: { text: "Saved" },
    })
    expect((await ours.settings.get()).identity.version).toBe(2)
  })

  test("signed out since: said here, where what you typed still is", async () => {
    const { page, type, server, replace } = await saved()
    type("brand", "Drift")
    server.signedIn = false
    await page.save()
    expect(page.state()).toMatchObject({
      busy: false,
      said: { isError: true, signIn: "/sign-in" },
      focus: { field: STATUS },
    })
    expect(replace).not.toHaveBeenCalled()
    expect(page.isDirty()).toBe(true)
    // In another tab.
    server.signedIn = true
    await page.save()
    expect(page.state().said).toEqual({ text: "Saved", isError: false })
  })

  test.each([
    [{ kind: "wrong" }, "Driftnet can’t save it like this. Check the fields."],
    [
      { kind: "limited", seconds: 61 },
      "Too many tries. Try again in 2 minutes.",
    ],
  ] as const)("refused as %j", async (no, text) => {
    const { list, show } = await saved()
    const page = sectionPage("identity", { api: async () => no, list })
    show(page)
    page.form.setFieldValue("fields.brand", "Drift")
    await page.save()
    expect(page.state().said).toEqual({ text, isError: true })
  })
})

describe("the legal name", () => {
  test("has its own way, and the list only hears that it is set", async () => {
    const { device, ours, server } = await open()
    const { list, section } = device()
    await ours.settings.get().then(list.put)
    const { page, type, comeBack } = await section("legal")
    type("legalName", "Jordan Sample")
    await page.save()
    expect(await ours.legal.get()).toEqual({
      legalName: "Jordan Sample",
      version: 1,
    })
    const { settings } = list.state()
    expect(settings?.isLegalNameSet).toBe(true)
    expect(JSON.stringify(settings)).not.toContain("Jordan")
    const { asked } = server
    comeBack()
    await vi.waitUntil(() => server.asked > asked)
    expect(page.form.state.values.fields.legalName).toBe("Jordan Sample")
  })
})

test("the legal name's page knows the rest, for its preview", async () => {
  const { device, ours } = await open()
  await ours.settings.update({
    section: "goals",
    patch: { monthlyTargetsCents: [100] },
    expectedVersion: 0,
  })
  const { list, section } = device()
  await section("legal")
  expect(list.state().settings?.goals.version).toBe(1)
})

describe("changed on another device", () => {
  /** Both have it open; the other one saves first. */
  async function both(brand = "Theirs") {
    const here = await saved()
    const there = await here.device().section("identity")
    there.type("brand", brand)
    await there.page.save()
    here.type("signature", "Mine")
    return here
  }

  test("Save shows both, and nothing is lost", async () => {
    const { page, ours } = await both()
    await page.save()
    expect(page.state()).toMatchObject({
      busy: false,
      said: null,
      conflict: { version: 2, theirs: { fields: { brand: "Theirs" } } },
      focus: { field: CONFLICT },
    })
    expect(page.form.state.values.fields).toMatchObject({
      brand: "RuntimeDrift",
      signature: "Mine",
    })
    expect((await ours.settings.get()).identity.value?.brand).toBe("Theirs")
    // Until you pick one, neither Save nor a new look changes anything.
    await page.save()
    expect(page.state().conflict).not.toBeNull()
  })

  test("theirs: the page shows it, saved", async () => {
    const { page } = await both()
    page.useTheirs()
    await page.save()
    page.useTheirs()
    expect(page.state()).toMatchObject({
      conflict: null,
      said: { text: "Now it is as on your other device." },
    })
    expect(page.isDirty()).toBe(false)
    expect(page.form.state.values.fields).toMatchObject({
      brand: "Theirs",
      signature: "",
    })
  })

  test("mine: takes its place", async () => {
    const { page, ours } = await both()
    await page.keepMine()
    expect(page.state().conflict).toBeNull()
    await page.save()
    await page.keepMine()
    expect(page.state()).toMatchObject({
      conflict: null,
      said: { text: "Saved" },
    })
    expect((await ours.settings.get()).identity).toMatchObject({
      version: 3,
      value: { brand: "RuntimeDrift", signature: "Mine" },
    })
  })

  test.each([
    ["didn't come through", true],
    ["found something to change", false],
  ])("mine %s, then Discard: it is as they saved it", async (_, isLost) => {
    const { page, type, server, ours } = await both()
    await page.save()
    if (isLost) server.works = false
    else type("publicName", "")
    await page.keepMine()
    expect(page.form.state.values.fields.signature).toBe("Mine")
    server.works = true
    page.discard()
    expect(page.form.state.values.fields).toMatchObject({
      publicName: "Vaelor Ashbound",
      brand: "Theirs",
      signature: "",
    })
    type("teamUrl", "https://example.com")
    await page.save()
    const { value } = (await ours.settings.get()).identity
    expect(value).toMatchObject({
      brand: "Theirs",
      teamUrl: "https://example.com",
    })
  })

  test("what they saved didn't come: said, and Save asks again", async () => {
    const { list, show } = await saved()
    const answers = [{ kind: "conflict" }, { kind: "failed" }] as const
    let nth = 0
    const api = async () => answers[nth++ % 2] ?? answers[0]
    const page = sectionPage("identity", { api, list })
    show(page)
    page.form.setFieldValue("fields.brand", "Drift")
    nth = 0
    await page.save()
    expect(page.state()).toMatchObject({ conflict: null, busy: false })
    expect(page.state().said?.text).toMatch(/^This section changed on another/)
  })

  test("before you typed anything it is just there", async () => {
    const { page, comeBack, device } = await saved()
    const there = await device().section("identity")
    there.type("brand", "Theirs")
    await there.page.save()
    comeBack()
    await vi.waitUntil(() => page.form.state.values.fields.brand === "Theirs")
    expect(page.isDirty()).toBe(false)
  })

  test("while you type it isn't", async () => {
    const { page, comeBack, server } = await both()
    const { asked } = server
    comeBack()
    await Promise.resolve()
    expect(server.asked).toBe(asked)
    expect(page.form.state.values.fields.brand).toBe("RuntimeDrift")
  })
})

describe("an answer that takes its time", () => {
  /** Coming back asks; the answer waits until `come()`. */
  async function late() {
    const all = await saved()
    let come = () => undefined as void
    all.server.holds = new Promise((resolve) => (come = resolve))
    const { asked } = all.server
    all.comeBack()
    await vi.waitUntil(() => all.server.asked > asked)
    return {
      ...all,
      come: async () => {
        come()
        await new Promise((resolve) => setTimeout(resolve, 30))
      },
    }
  }

  test("doesn't replace what you typed meanwhile", async () => {
    const { page, type, come } = await late()
    type("brand", "Drift")
    await come()
    expect(page.form.state.values.fields.brand).toBe("Drift")
    expect(page.isDirty()).toBe(true)
  })

  test("doesn't bring back what was there before a save", async () => {
    const { page, type, come, server, list, ours } = await late()
    await ours.settings.get().then(list.put)
    type("brand", "Drift")
    server.holds = Promise.resolve()
    await page.save()
    await come()
    expect(page.form.state.values.fields.brand).toBe("Drift")
    expect(list.state().settings?.identity).toMatchObject({
      version: 2,
      value: { brand: "Drift" },
    })
  })
})

describe("opening", () => {
  test("from the list it is there at once, and comes again", async () => {
    const { list, api, server, show } = await saved()
    server.works = false
    const page = sectionPage("identity", { api, list })
    show(page)
    expect(page.state().loaded).toBe(true)
    expect(page.form.state.values.fields.brand).toBe("RuntimeDrift")
    await vi.waitFor(() => expect(page.state().failed).toBe(false))
  })

  test("that failed can be tried again", async () => {
    const { device, server } = await open()
    server.works = false
    const { page } = await device().section("goals")
    expect(page.state()).toMatchObject({ loaded: false, failed: true })
    await page.tryAgain()
    expect(page.state().focus).toEqual({ field: TRY_AGAIN })
    server.works = true
    page.on.tryAgain()
    await vi.waitUntil(() => page.state().loaded)
    await vi.waitFor(() =>
      expect(page.state().focus).toEqual({ field: "main" })
    )
  })

  test("when nobody is signed in: to the sign-in page", async () => {
    const { api, server, show } = await open()
    server.signedIn = false
    const { replace } = show(sectionPage("goals", { api }))
    await vi.waitUntil(() => replace.mock.calls.length > 0)
    expect(replace).toHaveBeenCalledOnce()
  })

  test("left before it came: nothing happens any more", async () => {
    const { api, show } = await open()
    const page = sectionPage("goals", { api })
    show(page).stop()
    await new Promise((resolve) => setTimeout(resolve, 50))
    expect(page.state().loaded).toBe(false)
  })
})

test("Discard goes back to what was saved", async () => {
  const { page, type } = await saved()
  type("brand", "")
  await page.save()
  page.discard()
  expect(page.isDirty()).toBe(false)
  expect(errorsOf(page)).toEqual([])
  expect(page.state()).toMatchObject({
    said: { text: "Back to what was saved." },
    focus: { field: STATUS },
  })
})

describe("the offers", () => {
  const press = (value: string) => ({ currentTarget: { value } })

  async function two() {
    const { device, ours } = await open()
    const { page } = await device().section("offers")
    const fill = (at: number, name: string) => {
      const offers = page.form.state.values.offers.map((offer, index) =>
        index === at
          ? {
              ...offer,
              name,
              from: "600",
              to: "900",
              fromDays: "2",
              toDays: "4",
            }
          : offer
      )
      page.form.setFieldValue("offers", offers)
    }
    page.add()
    expect(page.state().focus).toEqual({ field: idOf.field("offers[0].name") })
    fill(0, "Speed fix")
    page.add()
    expect(page.state().focus).toEqual({ field: idOf.field("offers[1].name") })
    fill(1, "Care plan")
    const [first = "", second = ""] = page.form.state.values.offers.map(
      ({ offerId }) => offerId
    )
    const names = () => page.form.state.values.offers.map(({ name }) => name)
    return { page, ours, first, second, names, fill }
  }

  test("are moved up and down, and read out", async () => {
    const { page, first, second, names } = await two()
    page.on.up(press(second))
    expect(names()).toEqual(["Care plan", "Speed fix"])
    expect(page.state().told).toBe("Care plan moved up, now number 1.")
    expect(page.state().focus).toEqual({ field: idOf.up(second) })
    page.on.down(press(second))
    expect(names()).toEqual(["Speed fix", "Care plan"])
    // Already first; already last.
    page.on.up(press(first))
    page.on.down(press(second))
    expect(names()).toEqual(["Speed fix", "Care plan"])
  })

  test("are removed with a way back, and gone once saved", async () => {
    const { page, ours, first, names } = await two()
    page.on.remove(press(first))
    expect(page.state()).toMatchObject({
      told: "Speed fix removed. Undo is in its place.",
      focus: { field: idOf.undo(first) },
    })
    page.on.undo(press(first))
    expect(page.state()).toMatchObject({
      told: "Speed fix is back.",
      focus: { field: idOf.remove(first) },
    })
    page.on.remove(press(first))
    expect(names()).toHaveLength(2)
    await page.save()
    expect(names()).toEqual(["Care plan"])
    const { value } = (await ours.settings.get()).offers
    expect(value?.items).toHaveLength(1)
  })

  test("a message stays with its offer when that moves", async () => {
    const { page, second } = await two()
    page.form.setFieldValue("offers[1].to", "")
    await page.save()
    expect(errorsOf(page)).toEqual(["offers[1].to"])
    page.on.up(press(second))
    expect(errorsOf(page)).toEqual(["offers[0].to"])
  })

  test("thirty at most", async () => {
    const { page, names, first } = await two()
    for (let nth = 2; nth < 32; nth += 1) page.add()
    expect(names()).toHaveLength(30)
    page.on.remove(press(first))
    page.add()
    expect(names()).toHaveLength(31)
    page.on.undo(press(first))
    expect(page.state().focus).not.toEqual({ field: idOf.remove(first) })
  })
})

test("the time zone of this device, with one press", async () => {
  const { device } = await open()
  const { page } = await device().section("schedule")
  page.on.deviceZone()
  const { timeZone } = new Intl.DateTimeFormat().resolvedOptions()
  expect(page.form.state.values.fields.timeZone).toBe(timeZone)
  expect(page.state().told).toBe(`Time zone: ${timeZone}.`)
})

test("the buttons", async () => {
  const { page, type, ours } = await saved()
  type("brand", "Drift")
  const preventDefault = vi.fn<() => void>()
  page.on.submit({ preventDefault })
  expect(preventDefault).toHaveBeenCalledOnce()
  // While it is saved, nothing else happens.
  expect(page.state().busy).toBe(true)
  page.discard()
  page.add()
  page.on.deviceZone()
  expect(page.form.state.values.fields.brand).toBe("Drift")
  await vi.waitUntil(() => !page.state().busy)
  expect((await ours.settings.get()).identity.value?.brand).toBe("Drift")
  page.on.keepMine()
  expect(page.state().said?.text).toBe("Saved")
})

describe("the list", () => {
  test("says what is set, and hears of what a section saves", async () => {
    const { api, show, ours } = await open()
    const list = settingsListPage({ api })
    const shown = show(list)
    await vi.waitUntil(() => list.state().settings !== null)
    const lines = () => {
      const { settings } = list.state()
      return settings ? linesOf(settings).map(({ line }) => line) : []
    }
    expect(lines()).toEqual([null, null, null, null, null, null])
    shown.stop()
    const page = sectionPage("goals", { api, list })
    show(page)
    page.form.setFieldValue("fields.first", "3000")
    await page.save()
    expect(lines()).toEqual([null, null, null, null, "$3,000 a month", null])
    await ours.legal.update({ legalName: "Jordan Sample", expectedVersion: 0 })
    show(list)
    await vi.waitUntil(() => lines()[1] !== null)
    expect(lines()[1]).toBe("Only in proposals, contracts and invoices.")
  })

  test("didn't come: Retry; signed out: the sign-in page", async () => {
    const { api, show, server } = await open()
    const list = settingsListPage({ api })
    server.works = false
    const { replace, connect } = show(list)
    await vi.waitUntil(() => list.state().failed)
    list.tryAgain()
    await vi.waitUntil(() => list.state().focus !== null)
    expect(list.state().focus).toEqual({ field: TRY_AGAIN })
    server.works = true
    list.tryAgain()
    await vi.waitUntil(() => list.state().focus?.field === "main")
    expect(list.state().settings).not.toBeNull()
    // What is there stays when the next look fails.
    server.works = false
    connect(false)
    expect(list.state().offline).toBe(true)
    connect(true)
    await vi.waitUntil(() => !list.state().offline)
    expect(list.state().failed).toBe(false)
    server.works = true
    server.signedIn = false
    list.tryAgain()
    await vi.waitUntil(() => replace.mock.calls.length > 0)
    expect(replace).toHaveBeenCalledOnce()
  })
})

test("what is typed and switched goes into the form, and is drawn", async () => {
  const { device } = await open()
  const { list, section } = device()
  const { page } = await section("company")
  const drawn = vi.fn<() => void>()
  const stop = page.subscribe(drawn)
  page.on.type({ currentTarget: { name: "fields.town", value: "Larkhaven" } })
  page.on.flip({
    currentTarget: { name: "fields.isPastClient", checked: true },
  })
  const { fields } = page.form.state.values
  expect(fields).toMatchObject({ town: "Larkhaven", isPastClient: "yes" })
  page.on.flip({
    currentTarget: { name: "fields.isPastClient", checked: false },
  })
  expect(page.form.state.values.fields.isPastClient).toBe("")
  page.discard()
  expect(drawn).toHaveBeenCalledOnce()
  stop()
  page.discard()
  expect(drawn).toHaveBeenCalledOnce()

  const listDrawn = vi.fn<() => void>()
  const stopList = list.subscribe(listDrawn)
  list.tryAgain()
  expect(listDrawn).toHaveBeenCalledOnce()
  stopList()
  await vi.waitUntil(() => list.state().settings !== null)
  expect(listDrawn).toHaveBeenCalledOnce()
})

test("only a Save that found something moves the focus to it", () => {
  const focus = vi.fn<() => void>()
  const page = { querySelector: () => ({ focus }) }
  focusInvalid(0, page)
  expect(focus).not.toHaveBeenCalled()
  focusInvalid(1, page)
  expect(focus).toHaveBeenCalledOnce()
  focusInvalid(2, { querySelector: () => null })
  expect(focus).toHaveBeenCalledOnce()
})
