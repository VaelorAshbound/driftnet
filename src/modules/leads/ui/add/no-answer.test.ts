import { describe, expect, test } from "vite-plus/test"
import { useAddLead } from "#test/support/add-lead.ts"
import { leads } from "../../schema.ts"
import type { callApi } from "../list/state.ts"
import { addLead, isTried } from "./add-lead.ts"

// DN-71: "Add a lead" was sent and nothing came back: it is there, or it
// isn't, and nobody is added twice.
const open = useAddLead()

type Answer = Awaited<ReturnType<typeof callApi>>
/** Without our server: with these answers, one after the other. */
const alone = (answers: Answer[], told: string[] = []) =>
  addLead({
    api: (async () => answers.shift() ?? { kind: "failed" }) as typeof callApi,
    say: { tell: (_, words) => void told.push(`${words}`) },
    again: () => {},
    find: () => {},
  })

describe("no answer", () => {
  /** Our server has it, and says so to nobody. */
  const lose = (server: { after: () => void }) => {
    server.after = () => {
      server.after = () => undefined
      throw new Error("lost")
    }
  }

  test("sent again: it is added once", async () => {
    const { sheet, write, server, said, names } = await open()
    lose(server)
    write("Lark")
    await sheet.send()
    expect(sheet.state()).toMatchObject({
      isOpen: true,
      what: "Lark",
      said: { kind: "failed" },
    })
    await sheet.send()
    expect(await names()).toEqual(["Lark"])
    expect(said.told).toEqual(["Added: Lark"])
  })

  test("tapped twice at once: it is sent once", async () => {
    const { sheet, write, server, names } = await open()
    server.asked.length = 0
    write("Lark")
    await Promise.all([sheet.send(), sheet.send()])
    expect(server.asked).toEqual(["lead.add"])
    expect(await names()).toEqual(["Lark"])
  })

  test("then changed: the first may be there, and you say what it is", async () => {
    const { sheet, write, server, names } = await open()
    lose(server)
    write("Lark")
    await sheet.send()
    sheet.type("what", "Larkhaven")
    await sheet.send()
    expect(sheet.state().said).toEqual({ kind: "unsure", words: "Lark" })
    expect(await names()).toEqual(["Lark"])
    sheet.type("note", "Two of them")
    expect(sheet.state().said).toEqual({ kind: "unsure", words: "Lark" })
    await sheet.sendAsNew()
    expect(await names()).toEqual(["Lark", "Larkhaven"])
  })

  test.each([
    ["Lark", "Lark"],
    ["https://www.larkhaven.example/shop", "larkhaven.example"],
  ])("a look at whether “%s” is there", async (what, words) => {
    const { sheet, write, server, find } = await open()
    lose(server)
    write(what)
    await sheet.send()
    write("Something else", "Two of them")
    await sheet.send()
    sheet.on.look()
    // What was sent first, not what is typed now: that waits in the sheet.
    expect(find.mock.calls).toEqual([[words]])
    expect(sheet.state()).toMatchObject({
      isOpen: false,
      isAsking: false,
      what: "Something else",
      note: "Two of them",
      said: { kind: "unsure" },
    })
  })

  test("then refused, then as it was: it is added once", async () => {
    const { sheet, write, server, names, notes } = await open()
    lose(server)
    write("Lark", "Call")
    await sheet.send()
    sheet.type("what", "co.uk")
    await sheet.send()
    expect(sheet.state().problem.what).toBeDefined()
    sheet.type("what", "Lark")
    await sheet.send()
    expect(sheet.state().isOpen).toBe(false)
    expect(await names()).toEqual(["Lark"])
    expect(await notes()).toEqual(["Call"])
  })

  test("two without one: a look finds the one that came through", async () => {
    const { sheet, write, server, names, find } = await open()
    server.fails = 1
    write("Larkhavn")
    await sheet.send()
    lose(server)
    sheet.type("what", "Larkhaven")
    await sheet.send()
    sheet.type("note", "Two of them")
    await sheet.send()
    sheet.on.look()
    expect(find.mock.calls).toEqual([["Larkhaven"]])
    expect(await names()).toEqual(["Larkhaven"])
  })

  test("nor to which one came through: it is asked again", async () => {
    const { sheet, write, server, names } = await open()
    lose(server)
    write("Lark")
    await sheet.send()
    sheet.type("what", "Larkhaven")
    // The first answer says that another one is there, the second is lost.
    server.after = () => undefined
    let calls = 0
    server.wait = () => {
      calls += 1
      if (calls === 2) throw new Error("lost")
    }
    await sheet.send()
    expect(sheet.state().said).toEqual({ kind: "not-added" })
    server.wait = () => undefined
    await sheet.send()
    expect(sheet.state().said).toEqual({ kind: "unsure", words: "Lark" })
    expect(await names()).toEqual(["Lark"])
  })

  test("the first asked to be deleted: nobody is there, so this one is added", async () => {
    const { db, sheet, write, server, names, api } = await open()
    write("lark.example")
    await sheet.send()
    const [lead] = await db.select().from(leads)
    if (!lead) throw new Error("no lead")
    await api((ours) =>
      ours.lead.erase({ leadId: lead.id as never, isByRequest: true })
    )
    sheet.open()
    lose(server)
    write("lark.example")
    await sheet.send()
    sheet.type("what", "Larkhaven")
    await sheet.send()
    expect(sheet.state().isOpen).toBe(false)
    expect(await names()).toEqual(["Larkhaven"])
  })

  test("then the connection goes: as a new one waits, and is still unsure", async () => {
    const { sheet, write, server, names, connect, find } = await open()
    lose(server)
    write("Lark")
    await sheet.send()
    sheet.type("what", "Larkhaven")
    await sheet.send()
    connect(false)
    await sheet.sendAsNew()
    sheet.look()
    expect(find).not.toHaveBeenCalled()
    connect(true)
    await sheet.send()
    expect(sheet.state().said).toEqual({ kind: "unsure", words: "Lark" })
    expect(await names()).toEqual(["Lark"])
  })

  test("the same one again and again is one try", async () => {
    const { sheet, write, server, names } = await open()
    server.fails = 3
    write("Larkhavn")
    for (let nth = 0; nth < 3; nth += 1) await sheet.send()
    lose(server)
    sheet.type("what", "Larkhaven")
    await sheet.send()
    sheet.type("note", "Two of them")
    server.asked.length = 0
    await sheet.send()
    expect(sheet.state().said).toEqual({ kind: "unsure", words: "Larkhaven" })
    // This one, "Larkhavn" once, and "Larkhaven".
    expect(server.asked).toEqual(["lead.add", "lead.add", "lead.add"])
    expect(await names()).toEqual(["Larkhaven"])
  })

  test("none of them is the one that came through: you still have a way on", async () => {
    const answers: Answer[] = [
      { kind: "failed" },
      { kind: "used-key" },
      { kind: "used-key" },
    ]
    const sheet = alone(answers)
    sheet.type("what", "Lark")
    await sheet.send()
    sheet.type("what", "Larkhaven")
    await sheet.send()
    expect(sheet.state().said).toEqual({ kind: "unsure", words: "Lark" })
  })

  test("with a note since: refused, so it isn’t one that may be there", async () => {
    const { sheet, write, server, names, notes } = await open()
    lose(server)
    write("Lark")
    await sheet.send()
    sheet.type("note", "Call first")
    // The first answer says that another one is there, the second is lost.
    let calls = 0
    server.wait = () => {
      calls += 1
      if (calls === 2) throw new Error("lost")
    }
    await sheet.send()
    expect(sheet.state().said).toEqual({ kind: "not-added" })
    expect(isTried(sheet.state())).toBe(false)
    // Nor after one more without an answer: the id is taken for good.
    server.wait = () => {
      throw new Error("lost")
    }
    await sheet.send()
    expect(sheet.state().said).toEqual({ kind: "not-added" })
    expect(isTried(sheet.state())).toBe(false)
    expect(await names()).toEqual(["Lark"])
    expect(await notes()).toEqual([])
  })

  test("sent with a note, then without, then with it: the note isn’t there", async () => {
    const { sheet, write, server, notes } = await open()
    server.fails = 1
    write("Lark", "Call first")
    await sheet.send()
    lose(server)
    sheet.type("note", "")
    await sheet.send()
    sheet.type("note", "Call first")
    await sheet.send()
    expect(sheet.state().said).toEqual({ kind: "unsure", words: "Lark" })
    expect(isTried(sheet.state())).toBe(false)
    expect(await notes()).toEqual([])
  })

  test("then too many tries, on another tab: it may have been added", async () => {
    const told: string[] = []
    const answers: Answer[] = [
      { kind: "failed" },
      { kind: "limited", seconds: 60 },
    ]
    const sheet = alone(answers, told)
    sheet.type("what", "Lark")
    await sheet.send()
    await sheet.send()
    expect(told).toEqual([
      "“Lark” may have been added. It’s still in the sheet.",
      "“Lark” may have been added. It’s still in the sheet.",
    ])
  })

  test("as a new one, without an answer too: one try, and one lead more", async () => {
    const { sheet, write, server, names } = await open()
    lose(server)
    write("Lark")
    await sheet.send()
    sheet.type("what", "Larkhaven")
    await sheet.send()
    lose(server)
    await Promise.all([sheet.sendAsNew(), sheet.sendAsNew()])
    expect(sheet.state().tries).toHaveLength(1)
    await sheet.send()
    expect(await names()).toEqual(["Lark", "Larkhaven"])
  })

  test("too many tries while it asks which one: that is said", async () => {
    const sheet = alone([
      { kind: "failed" },
      { kind: "used-key" },
      { kind: "limited", seconds: 60 },
    ])
    sheet.type("what", "Lark")
    await sheet.send()
    sheet.type("what", "Larkhaven")
    await sheet.send()
    expect(sheet.state().said?.kind).toBe("limited")
  })

  test("one of the tries is refused now: the next one is asked", async () => {
    const sheet = alone([
      { kind: "failed" },
      { kind: "failed" },
      { kind: "used-key" },
      { kind: "wrong", fields: ["name"] },
      { kind: "done", value: { result: "added", leadId: "made up" } as never },
    ])
    for (const what of ["Lark", "Larkhaven", "Oak"]) {
      sheet.type("what", what)
      await sheet.send()
    }
    expect(sheet.state().said).toEqual({ kind: "unsure", words: "Larkhaven" })
  })

  test("as a new one, tapped twice: it is sent once, with nothing of before", async () => {
    const { sheet, write, server, names } = await open()
    lose(server)
    write("Lark")
    await sheet.send()
    sheet.type("what", "Larkhaven")
    await sheet.send()
    server.asked.length = 0
    await Promise.all([sheet.sendAsNew(), sheet.sendAsNew()])
    expect(server.asked).toEqual(["lead.add"])
    expect(await names()).toEqual(["Lark", "Larkhaven"])
    expect(sheet.state().tries).toEqual([])
  })

  test("then thrown away: the list is read again, it may be in it", async () => {
    const { sheet, write, server, again } = await open()
    write("Oak")
    sheet.discard()
    expect(again).not.toHaveBeenCalled()
    lose(server)
    sheet.open()
    write("Lark")
    await sheet.send()
    expect(sheet.state().tries).toHaveLength(1)
    sheet.discard()
    expect(again).toHaveBeenCalledOnce()
    expect(sheet.state().tries).toEqual([])
  })

  test("it never got there, then changed: added, nothing to say", async () => {
    const { sheet, write, server, names } = await open()
    server.fails = 1
    write("Lark")
    await sheet.send()
    sheet.type("what", "Larkhaven")
    expect(sheet.state().said).toBeNull()
    await sheet.send()
    expect(await names()).toEqual(["Larkhaven"])
  })
})
