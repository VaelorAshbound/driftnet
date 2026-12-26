// What the owner writes about a lead (DN-74, SPEC-leads L2). Nothing typed is
// lost by an error, and a note that was sent twice is one note. How it looks:
// notes-section.tsx.
import {
  listeners,
  type Refused,
  tooManyTries,
} from "#/modules/foundation/client"
import { newId } from "#/lib/ids"
import { asKept, isReadable } from "#/lib/readable"
import type { LeadId, LeadNote, NoteId } from "../../contract"
import { callApi } from "../list/state"
import type { LeadPage } from "./lead-page"

export const MOST_NOTES = 100
export const MOST_LETTERS = 5000

/** Where the focus can go. The first is their heading, always there. */
export const NOTES = "lead-notes"
export const NEW_NOTE = "lead-note"
export const EDIT_FIELD = "lead-note-edit"
export const CLASH = "lead-note-clash"
export const editOf = (noteId: string) => `edit-${noteId}`
export const undoOf = (noteId: string) => `undo-${noteId}`

export type NotesState = {
  /** A new one, as it is typed. */
  draft: string
  editing: null | {
    /** As it was when you began. */
    note: LeadNote
    text: string
    /** What another device made of it meanwhile. */
    clash?: LeadNote | "removed"
  }
  /** Which one is on its way. */
  busy: NoteId | typeof NEW_NOTE | null
  failed: { at: NoteId | typeof NEW_NOTE; words: string } | null
  /** Those that can come back, as long as this page is open. */
  removed: LeadNote[]
  /** "Discard this note?" */
  isAsking: boolean
  told: string
  /** `isIfLost`: after an answer, only if its button took the focus with it.
   *  By then you may be somewhere else. */
  focus: { field: string; isIfLost?: boolean } | null
}

const START: NotesState = {
  draft: "",
  editing: null,
  busy: null,
  failed: null,
  removed: [],
  isAsking: false,
  told: "",
  focus: null,
}

const byAge = (notes: LeadNote[]) =>
  notes.toSorted((one, other) => +other.createdAt - +one.createdAt)

/** Newest first, each in its place: also the removed ones, for Undo, and the
 *  one you write in that is gone meanwhile. */
export function shownNotes(
  notes: readonly LeadNote[],
  { removed, editing }: Pick<NotesState, "removed" | "editing">
): LeadNote[] {
  const shown = new Map(notes.map((note) => [note.noteId, note]))
  for (const note of [...removed, ...(editing ? [editing.note] : [])])
    if (!shown.has(note.noteId)) shown.set(note.noteId, note)
  return byAge([...shown.values()])
}

/** One that is there again has nothing to undo. */
export const stillRemoved = (
  notes: readonly LeadNote[],
  removed: readonly LeadNote[]
) => removed.filter((one) => notes.every(({ noteId }) => noteId !== one.noteId))

export const lettersOver = (text: string) => asKept(text).length - MOST_LETTERS
export const canSave = (text: string) =>
  isReadable(asKept(text)) && lettersOver(text) <= 0

const NO_ANSWER =
  "That didn’t reach Driftnet. What you wrote is still here, and trying again won’t save it twice."
const NOT_CHANGED = "That didn’t reach Driftnet. The note is as it was."
const FULL = `${MOST_NOTES} notes is the most. Remove one to`

/** What a no means, in words for this step. */
const wordsOf = (got: Refused, full: string, failed: string) => {
  if (got.kind === "wrong") return full
  if (got.kind === "limited") return tooManyTries(Math.ceil(got.seconds / 60))
  return failed
}

type NoteText = Pick<LeadNote, "noteId" | "text" | "version">
/** What was sent as this note, and maybe came through. */
type Tried = { noteId: NoteId; texts: string[] }

export type LeadNotes = ReturnType<typeof leadNotes>

export function leadNotes({
  page,
  api = callApi,
}: {
  page: Pick<LeadPage, "state" | "change" | "tryAgain" | "signedOut">
  api?: typeof callApi
}) {
  let state = START
  /** The same id for every try, so it is saved once. */
  let newNote: Tried | undefined
  let edited: Tried | undefined
  const { subscribe, tell } = listeners()
  const set = (next: Partial<NotesState>) => {
    state = { ...state, ...next }
    tell()
  }
  const focusOn = (field: string) => ({ focus: { field } })
  const answered = (field: string) => ({ focus: { field, isIfLost: true } })
  const isStill = () => state.busy !== null || page.state().offline
  const notes = () => page.state().lead?.notes ?? []
  const change = (next: (notes: LeadNote[]) => LeadNote[]) =>
    page.change((lead) => ({ ...lead, notes: next(lead.notes) }))

  const hasDraft = () => isReadable(asKept(state.draft))
  function hasChanges() {
    const { editing } = state
    return editing !== null && asKept(editing.text) !== editing.note.text
  }
  const hasWords = () => hasDraft() || hasChanges()

  const leadId = () => page.state().lead?.leadId as LeadId
  const send = ({ noteId, text, version }: NoteText) =>
    api((ours) =>
      ours.note.save({
        leadId: leadId(),
        noteId,
        text,
        expectedVersion: version,
      })
    )

  const isThere = (noteId: NoteId) =>
    notes().find((note) => note.noteId === noteId)

  /** All of them, as our server has them now. */
  async function readAgain() {
    const got = await api((ours) => ours.lead.get({ leadId: leadId() }))
    if (got.kind === "done") change(() => got.value.notes)
    return got
  }

  function stopped(
    at: NonNullable<NotesState["failed"]>["at"],
    got: Refused,
    full: string,
    failed = NO_ANSWER
  ) {
    set({ busy: null, failed: { at, words: wordsOf(got, full, failed) } })
    if (got.kind === "signed-out") page.signedOut()
    // The lead itself may be gone: then its page says so.
    if (got.kind === "missing") void page.tryAgain()
  }

  function saved({ noteId, text, version }: NoteText) {
    const now = new Date()
    const { createdAt = now } = isThere(noteId) ?? {}
    const note = { noteId, text, version, createdAt, updatedAt: now }
    change((all) =>
      byAge([note, ...all.filter((one) => one.noteId !== noteId)])
    )
  }

  const another = (): Tried => ({ noteId: newId<"Note">(), texts: [] })

  function wasSaved() {
    newNote = undefined
    set({
      busy: null,
      draft: "",
      failed: null,
      told: "Note saved.",
      ...answered(NEW_NOTE),
    })
  }

  async function save() {
    const text = asKept(state.draft)
    if (isStill() || !canSave(text)) return
    newNote ??= another()
    const isOnlyTry = ({ texts }: Tried) => texts.every((one) => one === text)
    // A try before came through, and you have seen it: other words are
    // another note.
    if (isThere(newNote.noteId) && !newNote.texts.includes(text))
      newNote = another()
    const tried = newNote.texts
    set({ busy: NEW_NOTE, failed: null, told: "" })
    let note = { noteId: newNote.noteId, text, version: 0 }
    let got = await send(note)
    if (got.kind === "conflict") {
      const read = await readAgain()
      if (read.kind !== "done") {
        tried.push(text)
        return stopped(NEW_NOTE, read, "")
      }
      const there = isThere(note.noteId)
      // It came through, and what another device made of it stays.
      if (there && tried.length > 0 && isOnlyTry(newNote)) return wasSaved()
      // Your own words from before: these are the later ones.
      const isMine = there && tried.includes(there.text)
      if (!isMine) newNote = another()
      const { noteId } = newNote
      note = { noteId, text, version: isMine ? there.version : 0 }
      got = await send(note)
    }
    if (got.kind !== "done") {
      newNote.texts.push(text)
      return stopped(NEW_NOTE, got, `${FULL} save this.`)
    }
    saved({ ...note, version: got.value.version })
    wasSaved()
  }

  function edit(noteId: NoteId) {
    if (state.busy) return
    const note = isThere(noteId)
    // The one you are in comes first: its words would be lost.
    if (note && !hasChanges()) {
      edited = { noteId, texts: [] }
      set({ editing: { note, text: note.text }, failed: null })
    }
    set(focusOn(state.editing?.clash ? CLASH : EDIT_FIELD))
  }

  /** `told`: after an answer. Else you did it, and nothing is on its way. */
  function closeEdit(told = "") {
    const { editing } = state
    if (!editing) return
    const edit = editOf(editing.note.noteId)
    set({
      editing: null,
      failed: null,
      isAsking: false,
      told,
      ...(told ? { busy: null, ...answered(edit) } : focusOn(edit)),
    })
    // A try before may have come through.
    if (!told && edited?.texts.length) void page.tryAgain()
  }

  async function saveEdit() {
    const { editing } = state
    if (!editing || isStill() || !canSave(editing.text)) return
    // A try before may have come through: then the old words are a change.
    if (!hasChanges() && !edited?.texts.length) return closeEdit()
    const { noteId, version } = editing.note
    const text = asKept(editing.text)
    const tried = edited?.texts ?? []
    set({ busy: noteId, failed: null, told: "" })
    let got = await send({ noteId, text, version })
    let theirs: LeadNote | undefined
    if (got.kind === "conflict" || got.kind === "missing") {
      // Somebody was here first. What did they do?
      const read = await readAgain()
      if (read.kind !== "done") {
        tried.push(text)
        return stopped(noteId, read, "")
      }
      theirs = isThere(noteId)
      if (theirs?.text === text) return closeEdit("Note saved.")
      // It was you: a try before came through.
      if (theirs && tried.includes(theirs.text))
        got = await send({ noteId, text, version: theirs.version })
    }
    if (got.kind === "done") {
      saved({ noteId, text, version: got.value.version })
      return closeEdit("Note saved.")
    }
    if (got.kind !== "conflict" && got.kind !== "missing") {
      tried.push(text)
      return stopped(noteId, got, `${FULL} save this.`)
    }
    const clash = theirs ?? "removed"
    set({ busy: null, editing: { ...editing, clash }, ...answered(CLASH) })
  }

  /** Over theirs, or as a new one when theirs is removed. */
  async function keepMine() {
    const { editing } = state
    if (!editing?.clash || isStill()) return
    const { clash, text } = editing
    const now = new Date()
    const note =
      clash === "removed"
        ? { noteId: newId<"Note">(), text: "", version: 0 }
        : clash
    edited = { noteId: note.noteId, texts: [] }
    set({
      editing: { note: { createdAt: now, updatedAt: now, ...note }, text },
      // Its button is gone, and the field is back.
      ...answered(EDIT_FIELD),
    })
    await saveEdit()
  }

  function useTheirs() {
    if (!state.busy) closeEdit()
  }

  function cancel() {
    if (state.busy) return
    if (hasChanges()) set({ isAsking: true })
    else closeEdit()
  }

  async function remove(noteId: NoteId) {
    const note = isThere(noteId)
    if (!note || isStill()) return
    set({ busy: noteId, failed: null, told: "" })
    const got = await api((ours) =>
      ours.note.remove({ noteId, isRemoved: true })
    )
    if (got.kind !== "done")
      return stopped(noteId, got, NOT_CHANGED, NOT_CHANGED)
    change((all) => all.filter((one) => one.noteId !== noteId))
    set({
      busy: null,
      removed: [...stillRemoved([note], state.removed), note],
      told: "Note removed.",
      ...answered(undoOf(noteId)),
    })
  }

  /** For a day, and not as the 101st. */
  async function bringBack(noteId: NoteId) {
    const note = state.removed.find((one) => one.noteId === noteId)
    if (!note || isStill()) return
    set({ busy: noteId, failed: null, told: "" })
    const got = await api((ours) =>
      ours.note.remove({ noteId, isRemoved: false })
    )
    if (got.kind !== "done") {
      const late = "It can’t come back any more: that works for a day."
      const failed = got.kind === "missing" ? late : NOT_CHANGED
      return stopped(noteId, got, `${FULL} bring this back.`, failed)
    }
    // Another device may have changed it. If that can't be read: as it was.
    const read = await readAgain()
    if (read.kind !== "done") change((all) => byAge([note, ...all]))
    set({
      busy: null,
      removed: state.removed.filter((one) => one !== note),
      told: "The note is back.",
      ...answered(editOf(noteId)),
    })
  }

  return {
    state: () => state,
    subscribe,
    hasWords,
    /** What isn't saved, for when there is no lead to save it with. */
    leftover: () => [
      ...(hasDraft() ? [asKept(state.draft)] : []),
      ...(hasChanges() ? [asKept(state.editing?.text ?? "")] : []),
    ],
    write: (draft: string) => set({ draft }),
    save,
    edit,
    rewrite: (text: string) => {
      if (state.editing) set({ editing: { ...state.editing, text } })
    },
    saveEdit,
    keepMine,
    useTheirs,
    cancel,
    keepWriting: () => set({ isAsking: false, ...focusOn(EDIT_FIELD) }),
    discard: () => closeEdit(),
    remove,
    bringBack,
    /** What a tap on this one starts, and doesn't wait for. */
    on: (noteId: NoteId) => ({
      edit: () => edit(noteId),
      remove: () => void remove(noteId),
      bringBack: () => void bringBack(noteId),
    }),
  }
}

const kept = new WeakMap<LeadPage, LeadNotes>()
/** The same as long as the page is open, also when its lead goes and there is
 *  nothing but words that weren't saved. */
export function notesOf(page: LeadPage): LeadNotes {
  const notes = kept.get(page) ?? leadNotes({ page, api: page.api })
  kept.set(page, notes)
  return notes
}
