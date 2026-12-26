// The notes on a lead's page (DN-74), with our real procedures. How they
// look: notes-section.browser.test.tsx.
import { describe, expect, test } from "vite-plus/test"
import { newId } from "#/lib/ids.ts"
import { eraseLead } from "#/modules/leads/forget/erase.ts"
import type { NoteId } from "../../contract.ts"
import { useLeadPage } from "../../../../../test/support/lead-page.ts"
import {
  CLASH,
  editOf,
  EDIT_FIELD,
  leadNotes,
  NEW_NOTE,
  notesOf,
  shownNotes,
  stillRemoved,
  undoOf,
} from "./notes.ts"

const openPage = useLeadPage()

/** A lead with these notes, the first one first, and its page. */
async function open(...texts: string[]) {
  const all = await openPage()
  const leadId = await all.see("1")
  const elsewhere = {
    save: async (noteId: NoteId, text: string, expectedVersion = 0) =>
      all.ours.note.save({ leadId, noteId, text, expectedVersion }),
    remove: async (noteId: NoteId, isRemoved = true) =>
      all.ours.note.remove({ noteId, isRemoved }),
  }
  const ids: NoteId[] = []
  for (const text of texts) {
    const noteId = newId<"Note">()
    await elsewhere.save(noteId, text)
    ids.push(noteId)
  }
  const { page, stop } = await all.show(leadId)
  const notes = leadNotes({ page, api: all.api })
  const there = async () =>
    (await all.ours.lead.get({ leadId })).notes.map(({ text }) => text)
  const here = () => page.state().lead?.notes.map(({ text }) => text)
  return { ...all, leadId, ids, page, stop, notes, elsewhere, there, here }
}

/** The next answer gets lost: our server did it, and nobody hears of it. */
const loseAnswers = (server: { after: () => unknown }) => {
  server.after = () => Promise.reject(new Error("lost"))
  return () => (server.after = () => undefined)
}

/** The next answers wait until they are let go. */
const holdAnswers = (server: { after: () => unknown }) => {
  const held: (() => void)[] = []
  server.after = () => new Promise<void>((go) => held.push(go))
  return {
    held,
    noMore: () => (server.after = () => undefined),
    letGo: () => held.forEach((go) => go()),
  }
}

describe("a new one", () => {
  test("is saved, stands on top, and the field is empty again", async () => {
    const { notes, here, there } = await open("The first")
    notes.write("  Call before noon. ")
    expect(notes.hasWords()).toBe(true)
    await notes.save()
    expect(here()).toEqual(["Call before noon.", "The first"])
    expect(await there()).toEqual(["Call before noon.", "The first"])
    expect(notes.state()).toMatchObject({
      draft: "",
      busy: null,
      told: "Note saved.",
      focus: { field: NEW_NOTE, isIfLost: true },
    })
    expect(notes.hasWords()).toBe(false)
  })

  test("nothing to read in it, or too long: it isn't sent", async () => {
    const { notes, server } = await open()
    const asked = server.asked.length
    for (const words of [" ", "\u200b", "a".repeat(5001)]) {
      notes.write(words)
      await notes.save()
    }
    expect(server.asked).toHaveLength(asked)
    expect(notes.state().draft).toHaveLength(5001)
  })

  test("the answer gets lost: what you wrote stays, and it is saved once", async () => {
    const { notes, server, there } = await open()
    notes.write("Once")
    server.after = () => Promise.reject(new Error("lost"))
    await notes.save()
    expect(notes.state()).toMatchObject({
      draft: "Once",
      failed: { at: NEW_NOTE },
    })
    server.after = () => undefined
    await notes.save()
    expect(await there()).toEqual(["Once"])
    expect(notes.state().failed).toBeNull()
  })

  test("lost, then written differently: one note, with the last words", async () => {
    const { notes, server, there, here } = await open()
    notes.write("Once")
    server.after = () => Promise.reject(new Error("lost"))
    await notes.save()
    server.after = () => undefined
    notes.write("Once more")
    await notes.save()
    expect(await there()).toEqual(["Once more"])
    expect(here()).toEqual(["Once more"])
  })

  test("lost, and removed on another device: saved as another one", async () => {
    const { notes, server, page, elsewhere, there, ours, leadId } = await open()
    notes.write("Once")
    server.after = () => Promise.reject(new Error("lost"))
    await notes.save()
    server.after = () => undefined
    const [note] = (await ours.lead.get({ leadId })).notes
    if (!note) throw new Error("none")
    await elsewhere.remove(note.noteId)
    notes.write("Once more")
    await notes.save()
    expect(await there()).toEqual(["Once more"])
    expect(page.state().lead?.notes).toHaveLength(1)
  })

  test("one after the other: two notes", async () => {
    const { notes, there, here } = await open()
    notes.write("One")
    await notes.save()
    notes.write("Two")
    await notes.save()
    expect(await there()).toEqual(["Two", "One"])
    expect(here()).toEqual(["Two", "One"])
  })

  test("lost, and the page shows it by now: another one is another one", async () => {
    const { notes, server, there, comeBack, here, answers } = await open()
    notes.write("Once")
    const heal = loseAnswers(server)
    await notes.save()
    heal()
    comeBack()
    await answers()
    expect(here()).toEqual(["Once"])
    notes.write("A different one")
    await notes.save()
    expect(await there()).toEqual(["A different one", "Once"])
  })

  test("lost, and the page shows it by now: the same words are saved", async () => {
    const { notes, server, there, comeBack, answers } = await open()
    notes.write("Once")
    const heal = loseAnswers(server)
    await notes.save()
    heal()
    comeBack()
    await answers()
    await notes.save()
    expect(notes.state()).toMatchObject({
      draft: "",
      failed: null,
      told: "Note saved.",
    })
    expect(await there()).toEqual(["Once"])
  })

  test("lost, then changed on another device: theirs stays, and so do other words", async () => {
    const { notes, server, elsewhere, there, ours, leadId } = await open()
    notes.write("Once")
    const heal = loseAnswers(server)
    await notes.save()
    heal()
    const [note] = (await ours.lead.get({ leadId })).notes
    await elsewhere.save(note?.noteId as NoteId, "Theirs, much better", 1)
    await notes.save()
    expect(await there()).toEqual(["Theirs, much better"])
    expect(notes.state().draft).toBe("")
  })

  test("lost with two different words, then changed elsewhere: none is lost", async () => {
    const { notes, server, elsewhere, there, ours, leadId } = await open()
    notes.write("Once")
    const heal = loseAnswers(server)
    await notes.save()
    heal()
    const [note] = (await ours.lead.get({ leadId })).notes
    await elsewhere.save(note?.noteId as NoteId, "Theirs", 1)
    notes.write("Once more")
    await notes.save()
    expect(await there()).toEqual(["Once more", "Theirs"])
  })

  test("what became of it can't be read: it failed, the words stay", async () => {
    const { notes, server } = await open()
    notes.write("Once")
    const heal = loseAnswers(server)
    await notes.save()
    heal()
    notes.write("Once more")
    server.failsAt = "lead.get"
    await notes.save()
    expect(notes.state()).toMatchObject({
      draft: "Once more",
      failed: { at: NEW_NOTE },
      busy: null,
    })
  })

  test("the last of two tries came through, and the page shows it: saved once", async () => {
    const { notes, server, there, comeBack, answers } = await open()
    notes.write("Once")
    server.works = false
    await notes.save()
    server.works = true
    notes.write("Once more")
    const heal = loseAnswers(server)
    await notes.save()
    heal()
    comeBack()
    await answers()
    await notes.save()
    expect(await there()).toEqual(["Once more"])
    expect(notes.state().draft).toBe("")
  })

  test("two tries came through, both answers lost: saved once", async () => {
    const { notes, server, there } = await open()
    const heal = loseAnswers(server)
    notes.write("Once")
    await notes.save()
    // The reading in between comes, the save after it is lost again.
    let answersToCome = 1
    server.after = () =>
      answersToCome-- > 0 ? undefined : Promise.reject(new Error("lost"))
    notes.write("Once more")
    await notes.save()
    heal()
    await notes.save()
    expect(await there()).toEqual(["Once more"])
  })

  test("while the page is read again: both are there", async () => {
    const { notes, server, elsewhere, comeBack, answers, here } =
      await open("Old")
    await elsewhere.save(newId<"Note">(), "From the laptop")
    const { held, noMore, letGo } = holdAnswers(server)
    comeBack()
    await expect.poll(() => held.length).toBeGreaterThan(1)
    noMore()
    notes.write("Mine")
    await notes.save()
    letGo()
    await answers()
    await expect.poll(here).toEqual(["Mine", "From the laptop", "Old"])
  })

  test("with 100 of them: refused in plain words, and the words stay", async () => {
    const { notes, server } = await open()
    notes.write("One more")
    Object.assign(server, { fails: 1, no: { kind: "wrong" } })
    await notes.save()
    expect(notes.state()).toMatchObject({
      draft: "One more",
      failed: {
        at: NEW_NOTE,
        words: "100 notes is the most. Remove one to save this.",
      },
    })
  })

  test("too many tries: when it works again", async () => {
    const { notes, server } = await open()
    notes.write("One more")
    Object.assign(server, { fails: 1, no: { kind: "limited", seconds: 61 } })
    await notes.save()
    expect(notes.state().failed?.words).toContain("2 minutes")
  })

  test("signed out: the page leaves, or says so; the words stay", async () => {
    const { notes, server, host } = await open()
    notes.write("One more")
    server.signedIn = false
    await notes.save()
    expect(host.location.replace).toHaveBeenCalledOnce()
    expect(notes.state()).toMatchObject({ draft: "One more", busy: null })
  })

  test("the lead was deleted meanwhile: its page says so", async () => {
    const { notes, page, db, leadId, answers } = await open()
    notes.write("Too late")
    await eraseLead(
      { db, hashKey: () => "made up" },
      {
        leadId,
        isByRequest: false,
      }
    )
    await notes.save()
    await answers()
    expect(page.state().isGone).toBe(true)
  })

  test("without a connection, or while one is sent: nothing goes out", async () => {
    const { notes, server, host } = await open()
    notes.write("One")
    host.navigator.onLine = false
    host.dispatchEvent(new Event("offline"))
    const asked = server.asked.length
    await notes.save()
    expect(server.asked).toHaveLength(asked)
    host.navigator.onLine = true
    host.dispatchEvent(new Event("online"))
    await Promise.all([notes.save(), notes.save()])
    const saves = server.asked.filter((name) => name === "note.save")
    expect(saves).toHaveLength(1)
  })
})

describe("changed", () => {
  test("in its place, and the focus is back on Edit", async () => {
    const { notes, ids, here, there } = await open("Old", "Other")
    const [old] = ids as [NoteId]
    notes.edit(old)
    expect(notes.state()).toMatchObject({
      editing: { text: "Old" },
      focus: { field: EDIT_FIELD },
    })
    expect(notes.hasWords()).toBe(false)
    notes.rewrite("New")
    expect(notes.hasWords()).toBe(true)
    await notes.saveEdit()
    expect(here()).toEqual(["Other", "New"])
    expect(await there()).toEqual(["Other", "New"])
    expect(notes.state()).toMatchObject({
      editing: null,
      focus: { field: editOf(old), isIfLost: true },
    })
  })

  test("the same words: nothing is sent, it closes", async () => {
    const { notes, ids, server } = await open("Old")
    notes.edit(ids[0] as NoteId)
    notes.rewrite("Old ")
    const asked = server.asked.length
    await notes.saveEdit()
    expect(server.asked).toHaveLength(asked)
    expect(notes.state().editing).toBeNull()
  })

  test("Cancel asks when something was changed", async () => {
    const { notes, ids } = await open("Old")
    notes.edit(ids[0] as NoteId)
    notes.rewrite("New")
    notes.cancel()
    expect(notes.state()).toMatchObject({ isAsking: true, editing: {} })
    notes.keepWriting()
    expect(notes.state().editing?.text).toBe("New")
    notes.cancel()
    notes.discard()
    expect(notes.state()).toMatchObject({ isAsking: false, editing: null })
    notes.edit(ids[0] as NoteId)
    notes.cancel()
    expect(notes.state()).toMatchObject({ isAsking: false, editing: null })
    // You did that yourself, now: it goes there wherever it was.
    expect(notes.state().focus).toEqual({ field: editOf(ids[0] as NoteId) })
  })

  test("twice in a row: the second isn't somebody else's", async () => {
    const { notes, ids, there } = await open("Old")
    const [old] = ids as [NoteId]
    for (const text of ["New", "Newer"]) {
      notes.edit(old)
      notes.rewrite(text)
      await notes.saveEdit()
      expect(notes.state().editing).toBeNull()
    }
    expect(await there()).toEqual(["Newer"])
  })

  test("the answer gets lost, then more words: they are all yours", async () => {
    const { notes, ids, server, there } = await open("Old")
    notes.edit(ids[0] as NoteId)
    notes.rewrite("Mine")
    const heal = loseAnswers(server)
    await notes.saveEdit()
    heal()
    notes.rewrite("Mine, and more")
    await notes.saveEdit()
    expect(notes.state().editing).toBeNull()
    expect(await there()).toEqual(["Mine, and more"])
  })

  test("the answer gets lost, then the old words: they are saved", async () => {
    const { notes, ids, server, there, here } = await open("Old")
    notes.edit(ids[0] as NoteId)
    notes.rewrite("Mine")
    const heal = loseAnswers(server)
    await notes.saveEdit()
    heal()
    notes.rewrite("Old")
    await notes.saveEdit()
    expect(notes.state().editing).toBeNull()
    expect(await there()).toEqual(["Old"])
    expect(here()).toEqual(["Old"])
  })

  test("the answer gets lost, then Discard: what was saved is shown", async () => {
    const { notes, ids, server, here } = await open("Old")
    notes.edit(ids[0] as NoteId)
    notes.rewrite("Mine")
    const heal = loseAnswers(server)
    await notes.saveEdit()
    heal()
    notes.cancel()
    notes.discard()
    await expect.poll(here).toEqual(["Mine"])
  })

  test("while one is on its way: no Edit, no Cancel, no Remove", async () => {
    const { notes, ids, server, there } = await open("Old", "Other")
    const [old, other] = ids as [NoteId, NoteId]
    notes.edit(old)
    notes.rewrite("Mine")
    const { held, noMore, letGo } = holdAnswers(server)
    const saving = notes.saveEdit()
    await expect.poll(() => held.length).toBe(1)
    noMore()
    notes.edit(other)
    notes.cancel()
    await notes.remove(other)
    expect(notes.state()).toMatchObject({
      busy: old,
      isAsking: false,
      editing: { text: "Mine" },
    })
    letGo()
    await saving
    expect(await there()).toEqual(["Other", "Mine"])
  })

  test("while it is being removed: no Edit", async () => {
    const { notes, ids, server } = await open("Old")
    const [old] = ids as [NoteId]
    const { held, noMore, letGo } = holdAnswers(server)
    const removing = notes.remove(old)
    await expect.poll(() => held.length).toBe(1)
    noMore()
    notes.edit(old)
    expect(notes.state().editing).toBeNull()
    letGo()
    await removing
  })

  test("another one while this one has changes: back to this one first", async () => {
    const { notes, ids } = await open("Old", "Other")
    const [old, other] = ids as [NoteId, NoteId]
    notes.edit(old)
    notes.rewrite("New")
    notes.edit(other)
    expect(notes.state()).toMatchObject({
      editing: { text: "New" },
      focus: { field: EDIT_FIELD },
    })
    notes.rewrite("Old")
    notes.edit(other)
    expect(notes.state().editing?.text).toBe("Other")
  })

  test("it failed: what you wrote stays", async () => {
    const { notes, ids, server } = await open("Old")
    const [old] = ids as [NoteId]
    notes.edit(old)
    notes.rewrite("New")
    server.works = false
    await notes.saveEdit()
    expect(notes.state()).toMatchObject({
      editing: { text: "New" },
      failed: { at: old },
      busy: null,
    })
  })

  test("on another device too: theirs and yours; theirs", async () => {
    const { notes, ids, elsewhere, here, there } = await open("Old")
    const [old] = ids as [NoteId]
    notes.edit(old)
    notes.rewrite("Mine")
    await elsewhere.save(old, "Theirs", 1)
    await notes.saveEdit()
    expect(notes.state()).toMatchObject({
      editing: { text: "Mine", clash: { text: "Theirs" } },
      focus: { field: CLASH, isIfLost: true },
    })
    notes.useTheirs()
    expect(notes.state().editing).toBeNull()
    expect(here()).toEqual(["Theirs"])
    expect(await there()).toEqual(["Theirs"])
  })

  test("on another device too: mine", async () => {
    const { notes, ids, elsewhere, there, here } = await open("Old")
    const [old] = ids as [NoteId]
    notes.edit(old)
    notes.rewrite("Mine")
    await elsewhere.save(old, "Theirs", 1)
    await notes.saveEdit()
    await notes.keepMine()
    expect(await there()).toEqual(["Mine"])
    expect(here()).toEqual(["Mine"])
    expect(notes.state().editing).toBeNull()
  })

  test("on another device too, while a new one is on its way: it waits", async () => {
    const { notes, ids, elsewhere, server } = await open("Old")
    const [old] = ids as [NoteId]
    notes.edit(old)
    notes.rewrite("Mine")
    await elsewhere.save(old, "Theirs", 1)
    await notes.saveEdit()
    expect(notes.hasWords()).toBe(true)
    notes.write("New one")
    const { held, noMore, letGo } = holdAnswers(server)
    const saving = notes.save()
    await expect.poll(() => held.length).toBe(1)
    noMore()
    notes.useTheirs()
    expect(notes.state()).toMatchObject({
      busy: NEW_NOTE,
      editing: { clash: { text: "Theirs" } },
    })
    letGo()
    await saving
    notes.useTheirs()
    expect(notes.state()).toMatchObject({ busy: null, editing: null })
  })

  test("theirs and yours stand there: Edit on another one goes to them", async () => {
    const { notes, ids, elsewhere } = await open("Old", "Other")
    const [old, other] = ids as [NoteId, NoteId]
    notes.edit(old)
    notes.rewrite("Mine")
    await elsewhere.save(old, "Theirs", 1)
    await notes.saveEdit()
    notes.edit(other)
    expect(notes.state()).toMatchObject({
      editing: { text: "Mine" },
      focus: { field: CLASH },
    })
  })

  test("mine, and that fails: back in the field, with the words", async () => {
    const { notes, ids, elsewhere, server } = await open("Old")
    const [old] = ids as [NoteId]
    notes.edit(old)
    notes.rewrite("Mine")
    await elsewhere.save(old, "Theirs", 1)
    await notes.saveEdit()
    server.works = false
    await notes.keepMine()
    expect(notes.state()).toMatchObject({
      editing: { text: "Mine" },
      failed: { at: old },
      focus: { field: EDIT_FIELD, isIfLost: true },
    })
  })

  test("on another device too, to the same words: it is done", async () => {
    const { notes, ids, elsewhere } = await open("Old")
    const [old] = ids as [NoteId]
    notes.edit(old)
    notes.rewrite("Same")
    await elsewhere.save(old, "Same", 1)
    await notes.saveEdit()
    expect(notes.state()).toMatchObject({ editing: null, failed: null })
  })

  test("removed on another device: it keeps its place, and can be a new one", async () => {
    const { notes, ids, elsewhere, page, there } = await open("Old", "Other")
    const [old] = ids as [NoteId]
    notes.edit(old)
    notes.rewrite("Mine")
    await elsewhere.remove(old)
    await notes.saveEdit()
    expect(notes.state().editing?.clash).toBe("removed")
    const shown = shownNotes(page.state().lead?.notes ?? [], notes.state())
    expect(shown.map(({ text }) => text)).toEqual(["Other", "Old"])
    await notes.keepMine()
    expect(await there()).toEqual(["Mine", "Other"])
    expect(notes.state().editing).toBeNull()
  })

  test("removed for good on another device: the same is asked", async () => {
    const { notes, ids, elsewhere, server } = await open("Old")
    const [old] = ids as [NoteId]
    notes.edit(old)
    notes.rewrite("Mine")
    await elsewhere.remove(old)
    Object.assign(server, { fails: 1, no: { kind: "missing" } })
    await notes.saveEdit()
    expect(notes.state()).toMatchObject({
      editing: { text: "Mine", clash: "removed" },
      failed: null,
    })
  })

  test("the lead was deleted meanwhile: its page says so", async () => {
    const { notes, ids, page, db, leadId, answers } = await open("Old")
    notes.edit(ids[0] as NoteId)
    notes.rewrite("Mine")
    await eraseLead(
      { db, hashKey: () => "made up" },
      { leadId, isByRequest: false }
    )
    await notes.saveEdit()
    await answers()
    expect(page.state().isGone).toBe(true)
    expect(notes.leftover()).toEqual(["Mine"])
  })

  test("what became of it can't be read: it failed, nothing is asked", async () => {
    const { notes, ids, elsewhere, server } = await open("Old")
    const [old] = ids as [NoteId]
    notes.edit(old)
    notes.rewrite("Mine")
    await elsewhere.save(old, "Theirs", 1)
    server.failsAt = "lead.get"
    await notes.saveEdit()
    expect(notes.state()).toMatchObject({
      editing: { text: "Mine" },
      failed: { at: old },
    })
    expect(notes.state().editing?.clash).toBeUndefined()
  })
})

describe("removed", () => {
  test("Undo stands in its place, has the focus, and brings it back", async () => {
    const { notes, ids, page, here, there } = await open("Old", "Other")
    const [old] = ids as [NoteId]
    await notes.remove(old)
    expect(here()).toEqual(["Other"])
    expect(await there()).toEqual(["Other"])
    const shown = shownNotes(page.state().lead?.notes ?? [], notes.state())
    expect(shown.map(({ text }) => text)).toEqual(["Other", "Old"])
    expect(notes.state()).toMatchObject({
      told: "Note removed.",
      focus: { field: undoOf(old), isIfLost: true },
    })
    await notes.bringBack(old)
    expect(here()).toEqual(["Other", "Old"])
    expect(await there()).toEqual(["Other", "Old"])
    expect(notes.state()).toMatchObject({
      removed: [],
      focus: { field: editOf(old), isIfLost: true },
    })
  })

  test("it failed: it is still there, and says so", async () => {
    const { notes, ids, here, server } = await open("Old")
    const [old] = ids as [NoteId]
    server.works = false
    await notes.remove(old)
    expect(here()).toEqual(["Old"])
    expect(notes.state().failed).toMatchObject({ at: old })
  })

  test("Undo, and its answer gets lost: it is there once", async () => {
    const { notes, ids, server, here, comeBack, answers, page } = await open(
      "Old",
      "Other"
    )
    const [old] = ids as [NoteId]
    await notes.remove(old)
    const heal = loseAnswers(server)
    await notes.bringBack(old)
    heal()
    comeBack()
    await answers()
    expect(here()).toEqual(["Other", "Old"])
    const all = page.state().lead?.notes ?? []
    expect(stillRemoved(all, notes.state().removed)).toEqual([])
    await notes.bringBack(old)
    expect(here()).toEqual(["Other", "Old"])
  })

  test("Undo while the page is read again: it is there once", async () => {
    const { notes, ids, server, here, comeBack, answers } = await open("Old")
    const [old] = ids as [NoteId]
    await notes.remove(old)
    const { held, noMore, letGo } = holdAnswers(server)
    const undoing = notes.bringBack(old)
    await expect.poll(() => held.length).toBe(1)
    noMore()
    comeBack()
    await expect.poll(here).toEqual(["Old"])
    letGo()
    await undoing
    await answers()
    expect(here()).toEqual(["Old"])
  })

  test("changed on another device before: Undo shows what came back", async () => {
    const { notes, ids, elsewhere, here, there } = await open("Old")
    const [old] = ids as [NoteId]
    await elsewhere.save(old, "Newer", 1)
    await notes.remove(old)
    await notes.bringBack(old)
    expect(await there()).toEqual(["Newer"])
    expect(here()).toEqual(["Newer"])
  })

  test("Undo, and removed on another device right after: it is gone", async () => {
    const { notes, ids, server, elsewhere, here } = await open("Old")
    const [old] = ids as [NoteId]
    await notes.remove(old)
    let isFirst = true
    server.after = async () => {
      if (isFirst) {
        isFirst = false
        await elsewhere.remove(old)
      }
    }
    await notes.bringBack(old)
    expect(here()).toEqual([])
  })

  test("Undo, and then it can't be read: as it was here", async () => {
    const { notes, ids, server, here } = await open("Old", "Other")
    const [old] = ids as [NoteId]
    await notes.remove(old)
    server.failsAt = "lead.get"
    await notes.bringBack(old)
    expect(here()).toEqual(["Other", "Old"])
    expect(notes.state()).toMatchObject({ removed: [], busy: null })
  })

  test("Undo when there are 100 again, or after a day", async () => {
    const { notes, ids, server } = await open("Old")
    const [old] = ids as [NoteId]
    await notes.remove(old)
    Object.assign(server, { fails: 1, no: { kind: "wrong" } })
    await notes.bringBack(old)
    expect(notes.state().failed?.words).toBe(
      "100 notes is the most. Remove one to bring this back."
    )
    Object.assign(server, { fails: 1, no: { kind: "missing" } })
    await notes.bringBack(old)
    expect(notes.state().failed?.words).toBe(
      "It can’t come back any more: that works for a day."
    )
  })

  test("its lead is gone: the page says so", async () => {
    const { notes, ids, page, db, leadId, answers } = await open("Old")
    await eraseLead(
      { db, hashKey: () => "made up" },
      {
        leadId,
        isByRequest: false,
      }
    )
    await notes.remove(ids[0] as NoteId)
    await answers()
    expect(page.state().isGone).toBe(true)
  })
})

test("what its buttons start", async () => {
  const { notes, ids, elsewhere, there } = await open("Old")
  const [old] = ids as [NoteId]
  const on = notes.on(old)
  on.edit()
  notes.rewrite("Mine")
  await elsewhere.save(old, "Theirs", 1)
  await notes.saveEdit()
  await notes.keepMine()
  await expect.poll(there).toEqual(["Mine"])
  await expect.poll(() => notes.state().busy).toBeNull()
  on.remove()
  await expect.poll(there).toEqual([])
  await expect.poll(() => notes.state().busy).toBeNull()
  on.bringBack()
  await expect.poll(there).toEqual(["Mine"])
})

describe("the lead goes while you write", () => {
  test("what you wrote is kept with its page", async () => {
    const { page, notes, ids } = await open("Old", "Other")
    const [old] = ids as [NoteId]
    expect(notesOf(page)).toBe(notesOf(page))
    expect(notes.leftover()).toEqual([])
    notes.write(" Half a thought ")
    notes.edit(old)
    expect(notes.leftover()).toEqual(["Half a thought"])
    notes.rewrite("Mine")
    expect(notes.leftover()).toEqual(["Half a thought", "Mine"])
  })
})
