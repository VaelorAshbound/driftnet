import { describe, expect, test } from "vite-plus/test"
import { useAddLead } from "#test/support/add-lead.ts"
import { leads } from "../../schema.ts"

// DN-71: "Add a lead" was sent and nothing came back: it is there, or it
// isn't, and nobody is added twice.
const open = useAddLead()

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
})
