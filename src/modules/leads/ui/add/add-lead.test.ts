import { eq } from "drizzle-orm"
import { describe, expect, test, vi } from "vite-plus/test"
import { useAddLead } from "#test/support/add-lead.ts"
import { pageGoes } from "#test/support/leads-page.ts"
import { leadNotes, leads } from "../../schema.ts"
import { addLead, NOTE, read, WHAT } from "./add-lead.ts"

// DN-71: the sheet "Add a lead", with our real procedures. How it looks:
// add-sheet.browser.test.tsx. When no answer comes: no-answer.test.ts.
const open = useAddLead()

test("it makes no id before it needs one: a Worker can’t while it starts", () => {
  const random = vi.spyOn(crypto, "getRandomValues")
  addLead({ again: () => {}, find: () => {} })
  expect(random).not.toHaveBeenCalled()
  random.mockRestore()
})

describe("what was typed", () => {
  test.each([
    ["", { kind: "nothing" }],
    ["Larkhaven Bakery", { kind: "name", name: "Larkhaven Bakery" }],
    ["J. Sample", { kind: "name", name: "J. Sample" }],
    ["Example Co.", { kind: "name", name: "Example Co." }],
    ["Co.", { kind: "name", name: "Co." }],
    [
      " www.Larkhaven.example ",
      {
        kind: "site",
        website: "www.Larkhaven.example",
        host: "larkhaven.example",
        shown: "larkhaven.example",
      },
    ],
    [
      "https://larkhaven.example/shop",
      {
        kind: "site",
        website: "https://larkhaven.example/shop",
        host: "larkhaven.example",
        shown: "larkhaven.example/shop",
      },
    ],
    [
      "https://www.bücher.example/",
      {
        kind: "site",
        website: "https://www.bücher.example/",
        host: "bücher.example",
        shown: "bücher.example",
      },
    ],
    ["\u200b", { kind: "nothing" }],
    ["info@lark.example", { kind: "broken" }],
    ["https://no site", { kind: "broken" }],
    ["http://larkhaven", { kind: "broken" }],
  ])("“%s”", (what, typed) => expect(read(what)).toEqual(typed))
})

describe("added", () => {
  test("the sheet closes, it is said, and the list is read again", async () => {
    const { sheet, write, said, again, names, notes, hasWords } = await open()
    write("larkhaven.example", " Call before noon. ")
    expect(hasWords()).toBe(true)
    await sheet.send()
    expect(sheet.state()).toMatchObject({ isOpen: false, what: "", note: "" })
    expect(said.told).toEqual(["Added: larkhaven.example"])
    expect(again).toHaveBeenCalledOnce()
    expect(await names()).toEqual(["larkhaven.example"])
    expect(await notes()).toEqual(["Call before noon."])
    expect(hasWords()).toBe(false)
  })

  test("added, known or back: the message opens that lead", async () => {
    const { sheet, write, said, opened, db } = await open()
    for (let nth = 0; nth < 2; nth += 1) {
      sheet.open()
      write("lark.example")
      await sheet.send()
      said.open()
    }
    const [lead] = await db.select().from(leads)
    expect(opened.mock.calls).toEqual([
      [lead?.id, "lark.example"],
      [lead?.id, "lark.example"],
    ])
  })

  test("the same website twice is one lead, the same name twice is two", async () => {
    const { sheet, write, said, names } = await open()
    for (const what of ["lark.example", "www.lark.example", "Lark", "Lark"]) {
      sheet.open()
      write(what)
      await sheet.send()
    }
    expect(said.told).toEqual([
      "Added: lark.example",
      "You have this one already: lark.example",
      "Added: Lark",
      "Added: Lark",
    ])
    expect(await names()).toHaveLength(3)
  })

  test("known, with a note: it is with the lead", async () => {
    const { sheet, write, said, notes } = await open()
    write("lark.example")
    await sheet.send()
    sheet.open()
    write("lark.example", "Closed on Mondays.")
    await sheet.send()
    expect(said.told[1]).toBe(
      "You have this one already: Your note is with lark.example."
    )
    expect(await notes()).toEqual(["Closed on Mondays."])
  })

  test("dismissed once: it is back, and that is said", async () => {
    const { db, sheet, write, said } = await open()
    write("lark.example")
    await sheet.send()
    await db.update(leads).set({ status: "dismissed" })
    sheet.open()
    write("lark.example")
    await sheet.send()
    expect(said.told[1]).toBe("Back in New: You dismissed lark.example once.")
    const [lead] = await db.select().from(leads)
    expect(lead?.status).toBe("new")
  })
})

describe("not sent", () => {
  test.each([
    ["", "", { what: "Enter a website or a name." }, WHAT],
    [
      "https://no site",
      "",
      {
        what: "That isn’t a website. Try it like example.com, or type a name.",
      },
      WHAT,
    ],
    ["a".repeat(201), "", { what: "A name has at most 200 characters." }, WHAT],
    [
      "Lark",
      "a".repeat(6500),
      { note: "That’s 1,500 characters too long." },
      NOTE,
    ],
  ])("“%.20s”, “%.5s”", async (what, note, problem, field) => {
    const { sheet, write, server } = await open()
    server.asked.length = 0
    write(what, note)
    await sheet.send()
    expect(sheet.state()).toMatchObject({
      problem,
      focus: { field },
      what,
      note,
    })
    expect(server.asked).toEqual([])
    // It is about what it said until you change that.
    sheet.type(field === WHAT ? "what" : "note", "Lark")
    expect(Object.values(sheet.state().problem).filter(Boolean)).toEqual([])
  })

  test("without a connection: the words stay, and go when it is back", async () => {
    const { sheet, write, connect, names } = await open()
    write("Lark")
    connect(false)
    expect(sheet.state().offline).toBe(true)
    await sheet.send()
    expect(await names()).toEqual([])
    connect(true)
    expect(sheet.state()).toMatchObject({ offline: false, what: "Lark" })
    await sheet.send()
    expect(await names()).toEqual(["Lark"])
  })

  test("without a connection the sheet doesn’t open", async () => {
    const { sheet, connect } = await open()
    sheet.close()
    connect(false)
    sheet.open()
    expect(sheet.state().isOpen).toBe(false)
  })
})

describe("our server says no", () => {
  test("not a website after all: said at the field, the words stay", async () => {
    const { sheet, write, names } = await open()
    write("co.uk", "Note")
    await sheet.send()
    expect(sheet.state()).toMatchObject({
      isOpen: true,
      what: "co.uk",
      note: "Note",
      focus: { field: WHAT },
      problem: { what: expect.stringContaining("isn’t a website") },
    })
    expect(await names()).toEqual([])
  })

  test("it has 100 notes: said, nothing is saved, the words stay", async () => {
    const { db, sheet, write, notes } = await open()
    write("lark.example")
    await sheet.send()
    const [lead] = await db.select().from(leads)
    if (!lead) throw new Error("no lead")
    await db.insert(leadNotes).values(
      Array.from({ length: 100 }, (_, nth) => ({
        leadId: lead.id,
        cameWithId: lead.id,
        text: `Note ${nth}`,
      }))
    )
    sheet.open()
    write("lark.example", "One more")
    await sheet.send()
    expect(sheet.state()).toMatchObject({
      isOpen: true,
      note: "One more",
      said: { kind: "full" },
    })
    expect(await notes()).toHaveLength(100)
    // Without it, it goes.
    sheet.type("note", "")
    expect(sheet.state().said).toBeNull()
    await sheet.send()
    expect(sheet.state().isOpen).toBe(false)
  })

  test("too many tries: said, with when", async () => {
    const { sheet, write, server } = await open()
    server.no = { kind: "limited", seconds: 61 }
    server.fails = 1
    write("Lark")
    await sheet.send()
    expect(sheet.state()).toMatchObject({
      what: "Lark",
      said: {
        kind: "limited",
        words: "Too many tries. Try again in 2 minutes.",
      },
    })
  })

  test("signed out: to the sign-in page", async () => {
    const { sheet, write, server, host } = await open()
    server.signedIn = false
    write("Lark")
    await sheet.send()
    expect(host.location.replace).toHaveBeenCalledOnce()
    expect(sheet.state()).toMatchObject({ what: "Lark", isSending: false })
  })
})

describe("closed", () => {
  test("empty: at once", async () => {
    const { sheet } = await open()
    sheet.close()
    expect(sheet.state()).toMatchObject({ isOpen: false, isAsking: false })
  })

  test("with words in it: asks, and keeps or drops them", async () => {
    const { sheet, write } = await open()
    write("", "A thought")
    sheet.close()
    expect(sheet.state()).toMatchObject({ isOpen: true, isAsking: true })
    sheet.keep()
    expect(sheet.state()).toMatchObject({ isAsking: false, note: "A thought" })
    sheet.close()
    sheet.discard()
    expect(sheet.state()).toMatchObject({
      isOpen: false,
      isAsking: false,
      note: "",
    })
  })

  test("not while it is on its way", async () => {
    const { sheet, write } = await open()
    write("Lark")
    const sent = sheet.send()
    sheet.close()
    expect(sheet.state()).toMatchObject({ isOpen: true, isAsking: false })
    await sent
    expect(sheet.state().isOpen).toBe(false)
  })

  // Without this a new version would take them on the way (DN-100).
  test("to another screen: the words are said to come along", async () => {
    const { isCarried } = await open()
    expect(isCarried()).toBe(true)
  })

  test("with the browser’s tab: it asks first, if there are words", async () => {
    const { sheet, stop, host, hasWords } = await open()
    const leave = () => {
      const event = new Event("beforeunload", { cancelable: true })
      host.dispatchEvent(event)
      return event.defaultPrevented
    }
    expect(leave()).toBe(false)
    sheet.type("note", "A thought")
    expect(leave()).toBe(true)
    // Also from another tab of the app, where the sheet isn't.
    stop()
    expect(leave()).toBe(true)
    expect(hasWords()).toBe(true)
    sheet.discard()
    expect(leave()).toBe(false)
    expect(hasWords()).toBe(false)
  })

  test("not when the page goes anyway, after it asked itself", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout"] })
    const { sheet, host } = await open()
    sheet.type("note", "A thought")
    pageGoes()
    const event = new Event("beforeunload", { cancelable: true })
    host.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(false)
    vi.runAllTimers()
  })

  test("by leaving the tab: the words are there when you come back", async () => {
    const { sheet, write, stop, host } = await open()
    write("Lark")
    sheet.close()
    stop()
    expect(sheet.state()).toMatchObject({
      isOpen: false,
      isAsking: false,
      what: "Lark",
    })
    sheet.watch(host)
    sheet.open()
    expect(sheet.state()).toMatchObject({ isOpen: true, what: "Lark" })
  })
})

test.each([
  [
    "it didn’t get through",
    1,
    [
      "No answer from Driftnet: “Lark” may have been added. It’s still in the sheet.",
    ],
  ],
  ["it did", 0, ["Added: Lark"]],
])("left on the way, and %s: it is said", async (_, fails, told) => {
  const { sheet, write, server, stop, said } = await open()
  server.fails = fails
  write("Lark")
  const sent = sheet.send()
  stop()
  await sent
  expect(said.told).toEqual(told)
})

test("left on the way, and they asked to be deleted: no “yet”", async () => {
  const { db, sheet, write, stop, said, api } = await open()
  write("lark.example")
  await sheet.send()
  const [lead] = await db.select().from(leads)
  if (!lead) throw new Error("no lead")
  await api((ours) =>
    ours.lead.erase({ leadId: lead.id as never, isByRequest: true })
  )
  sheet.open()
  write("lark.example")
  const sent = sheet.send()
  stop()
  await sent
  expect(said.told.at(-1)).toBe(
    "Not added: “lark.example” asked to be deleted. It’s still in the sheet."
  )
})

test("they asked to be deleted: said, and the next one can be added", async () => {
  const { db, sheet, write, names, api } = await open()
  write("lark.example")
  await sheet.send()
  const [lead] = await db.select().from(leads)
  if (!lead) throw new Error("no lead")
  await api((ours) =>
    ours.lead.erase({ leadId: lead.id as never, isByRequest: true })
  )
  expect(await db.select().from(leads).where(eq(leads.id, lead.id))).toEqual([])
  sheet.open()
  write("lark.example")
  await sheet.send()
  expect(sheet.state()).toMatchObject({
    isOpen: true,
    what: "lark.example",
    said: { kind: "blocked" },
  })
  sheet.type("what", "Larkhaven")
  await sheet.send()
  expect(await names()).toEqual(["Larkhaven"])
})

test("what the form’s fields and buttons start", async () => {
  const { sheet, names, notes } = await open()
  sheet.on.what({ target: { value: "Lark" } })
  sheet.on.note({ target: { value: "A thought" } })
  sheet.on.change(true)
  expect(sheet.state().isAsking).toBe(false)
  sheet.on.change(false)
  expect(sheet.state().isAsking).toBe(true)
  sheet.keep()
  const preventDefault = vi.fn<() => void>()
  sheet.on.submit({ preventDefault })
  expect(preventDefault).toHaveBeenCalledOnce()
  await vi.waitUntil(() => !sheet.state().isOpen)
  expect(await names()).toEqual(["Lark"])
  expect(await notes()).toEqual(["A thought"])
  sheet.open()
  sheet.on.what({ target: { value: "Larkhaven" } })
  sheet.on.sendAsNew()
  await vi.waitUntil(() => !sheet.state().isOpen)
  expect(await names()).toEqual(["Lark", "Larkhaven"])
})

test.each([
  [5001, "That’s 1 character too long."],
  [6500, "That’s 1,500 characters too long."],
])("a note of %i letters", async (letters, words) => {
  const { sheet, write } = await open()
  // Spaces around it don't count, and a new line is one, as on our server.
  write("Lark", ` ${"a".repeat(letters - 2)}\r\nb `)
  await sheet.send()
  expect(sheet.state().problem.note).toBe(words)
})
