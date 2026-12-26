// Save, Dismiss and Undo in the Leads list (DN-70): the row goes at once, and
// comes back when our server says no. The list itself: leads-page.ts.
import type { LeadOverview, LeadRow, LeadStatus } from "../../contract"
import { askServer, type Outcome, type Wanted } from "./ask-server"
import { byAge, isOlder, LIST, rowOf } from "./places"
import type { Say } from "./says"
import type { callApi, LeadsState } from "./state"
import { actionsOf, doneWord, VIEW_OF } from "./words"

/** How long a row takes to fold away: --duration-base. Until the next one
 *  stands still, a second tap would hit a lead that nobody has read. */
export const LEAVES_MS = 200
/** Where the row stays, its other button takes the place of the one you
 *  tapped: the second of two quick taps isn't for that one. */
export const RESTS_MS = 500

/** One move of one lead, as it was before. */
type Move = Wanted & {
  lead: LeadRow
  /** The list it was in. */
  from: string
}

type List = {
  state: () => LeadsState
  set: (next: Partial<LeadsState>) => void
  api: typeof callApi
  say: Say
  /** Reads the list and the counts again. */
  again: () => Promise<boolean>
  /** Whether somebody has the list open. */
  isOpen: () => boolean
  signedOut: () => void
}

const questionOf = ({ view, sourceId, words, isEverywhere }: LeadsState) =>
  JSON.stringify([view, sourceId, words, isEverywhere])

const isIn = (state: LeadsState, status: LeadStatus) =>
  state.isEverywhere || VIEW_OF[status] === state.view

/** The counts, with one lead that moves. */
function moved(
  overview: LeadOverview | null,
  from: LeadStatus,
  to: LeadStatus
): LeadOverview | null {
  const [left, joined] = [VIEW_OF[from], VIEW_OF[to]]
  if (!overview || left === joined) return overview
  const counts = { ...overview.counts }
  counts[left] = Math.max(0, counts[left] - 1)
  counts[joined] += 1
  return { ...overview, counts }
}

/** What the rows still have to say once they are read again. Those of a page
 *  that wasn't are the same objects as before. */
export function stillSaid(
  { notes, rows: before }: Pick<LeadsState, "notes" | "rows">,
  rows: LeadRow[]
): LeadsState["notes"] {
  const notRead = new Set(before)
  const statusOf = new Map(before?.map((row) => [row.leadId, row.status]))
  const still: LeadsState["notes"] = {}
  for (const row of rows) {
    const note = notes[row.leadId]
    if (!note) continue
    if (note.kind === "changed" || notRead.has(row)) still[row.leadId] = note
    // It came through, or can't be done any more: nothing to try again.
    else if (actionsOf(row).includes(note.to)) {
      const isAsBefore = row.status === statusOf.get(row.leadId)
      still[row.leadId] = { ...note, kind: isAsBefore ? "failed" : "changed" }
    }
  }
  return still
}

const without = (notes: LeadsState["notes"], leadId: string) =>
  Object.fromEntries(Object.entries(notes).filter(([id]) => id !== leadId))

/** The same lead, with another status. Only a new one leaves by itself. */
const as = (lead: LeadRow, status: LeadStatus): LeadRow => ({
  ...lead,
  status,
  leavesAt: status === "new" ? lead.leavesAt : null,
})

export function decisions({
  state,
  set,
  api,
  say,
  again,
  isOpen,
  signedOut,
}: List) {
  const follow = askServer(api)
  /** All of them: a list that was asked for before one is out of date. */
  let made = 0
  /** Which one was the last of each lead. */
  const movedAt = new Map<string, number>()
  /** Such a list came: it is read again after the last answer. */
  let isLate = false
  /** What Undo takes back. */
  let last: Move | undefined
  /** The last move of each lead that has no answer yet. One goes after the
   *  other: the second needs the version that the first one made. */
  const moves = new Map<string, { answer: Promise<Outcome> }>()
  let folding: ReturnType<typeof setTimeout> | undefined
  let resting: string | undefined
  let rest: ReturnType<typeof setTimeout> | undefined

  // ── What the list shows ──

  /** Where the focus was goes away, unless you went on already. */
  const focusOn = (leadId: string | undefined) => ({
    focus: { field: leadId ? rowOf(leadId) : LIST, isIfLost: true },
  })

  /** Out of the list, and the focus to `next` if it is there, or to the one
   *  beside it. */
  function drop(leadId: string, next?: string) {
    const { rows: before, unseen, held } = state()
    if (!before) return
    const at = before.findIndex((row) => row.leadId === leadId)
    const goal = before.find((row) => row.leadId === next)
    if (at < 0) {
      // A list without it came first: what is left is where the focus goes.
      if (next !== undefined) set(focusOn((goal ?? before[unseen])?.leadId))
      return
    }
    const rows = before.toSpliced(at, 1)
    // The ones on top waited for you to be done with those below.
    const isDone = rows.length <= unseen
    const beside = at > unseen ? (rows[at] ?? rows[at - 1]) : rows[at]
    set({
      rows,
      ...(isDone && { unseen: 0 }),
      ...(isDone && held && { ...held, held: null }),
      ...focusOn((goal ?? (isDone ? rows[0] : beside))?.leadId),
    })
  }

  /** Where it belongs in this list, if it does. */
  function put(lead: LeadRow, from: string) {
    const { rows, nextCursor, end } = state()
    if (!rows) return
    const others = rows.filter(({ leadId }) => leadId !== lead.leadId)
    const isHere = others.length < rows.length
    if (!isIn(state(), lead.status)) return drop(lead.leadId)
    // Another list: whether it is one of these, only our server knows.
    if (!isHere && questionOf(state()) !== from) return
    // It comes with the next page, which starts after `end`.
    if (nextCursor && end && isOlder(lead, end)) return
    show(lead)
  }

  /** In its place, and to be seen: not with the new ones that wait on top. */
  function show(lead: LeadRow) {
    const { rows, unseen } = state()
    const others = (rows ?? []).filter(({ leadId }) => leadId !== lead.leadId)
    const next = [...others, lead].toSorted(byAge)
    set({ rows: next, unseen: Math.min(unseen, next.indexOf(lead)) })
  }

  function stopFolding() {
    clearTimeout(folding)
    folding = undefined
    set({ leaving: null })
  }

  // ── What our server says ──

  /** Whether it is still the last thing that was wanted for this lead. */
  async function send(move: Move): Promise<Outcome | undefined> {
    const { leadId } = move.lead
    made += 1
    movedAt.set(leadId, made)
    const mine = { answer: follow(move, moves.get(leadId)?.answer) }
    moves.set(leadId, mine)
    const outcome = await mine.answer
    const isLast = moves.get(leadId) === mine
    if (isLast) moves.delete(leadId)
    const row = state().rows?.find((one) => one.leadId === leadId)
    if (isLast && row) replace({ ...row, version: outcome.version })
    if (outcome.kind === "signed-out") signedOut()
    if (moves.size === 0 && isLate) {
      isLate = false
      void again()
    }
    return isLast ? outcome : undefined
  }

  const replace = (row: LeadRow) =>
    set({
      rows: (state().rows ?? []).map((one) =>
        one.leadId === row.leadId ? row : one
      ),
    })

  function gone({ lead }: Move) {
    if (state().leaving?.leadId === lead.leadId) stopFolding()
    drop(lead.leadId)
    say.tell("That lead is gone", `${lead.name} isn’t in Driftnet any more.`)
    void again()
  }

  // ── What you do ──

  function decide(leadId: string, to: LeadStatus) {
    const { rows, leaving, offline, stale, unseen, notes, overview } = state()
    const shown = rows?.slice(unseen) ?? []
    const at = shown.findIndex((row) => row.leadId === leadId)
    const lead = shown[at]
    if (!lead || leaving || offline || stale) return undefined
    if (resting === leadId) return undefined
    if (!actionsOf(lead).includes(to)) return undefined
    const from = questionOf(state())
    const move: Move = { lead, to, known: lead, from, isUndo: false }
    last = move
    set({
      notes: without(notes, leadId),
      back: null,
      overview: moved(overview, lead.status, to),
    })
    if (isIn(state(), to)) {
      replace(as(lead, to))
      set(focusOn(leadId))
      resting = leadId
      clearTimeout(rest)
      rest = setTimeout(() => (resting = undefined), RESTS_MS)
    } else {
      set({ leaving: { leadId, to } })
      const next = (shown[at + 1] ?? shown[at - 1])?.leadId ?? ""
      folding = setTimeout(() => {
        stopFolding()
        // In another list by now, it may be one of those.
        if (questionOf(state()) === from || state().stale) drop(leadId, next)
      }, LEAVES_MS)
    }
    say.done(doneWord(to), lead.name, () => void undo())
    return finish(move)
  }

  async function finish(move: Move) {
    const { lead, to, from } = move
    const outcome = await send(move)
    if (!outcome) return
    const word = doneWord(to).toLowerCase()
    if (outcome.kind === "signed-out") {
      if (!isOpen()) say.tell(`Not ${word}`, `${lead.name}. You’re signed out.`)
      return
    }
    const { version, status } = outcome
    const isLast = last === move
    if (outcome.kind === "done" && !outcome.isElsewhere) {
      // Undo starts from what it is now.
      if (isLast) last = { ...move, known: outcome }
      return
    }
    // There is nothing of yours to take back.
    if (isLast) {
      last = undefined
      say.close()
    }
    if (outcome.kind === "gone") return gone(move)
    if (outcome.kind === "done")
      return say.tell(`Already ${word} on another device`, lead.name)
    if (state().leaving?.leadId === lead.leadId) stopFolding()
    const name = outcome.kind === "changed" ? outcome.name : lead.name
    const row = as({ ...lead, version, name }, status)
    const isHere = isOpen() && questionOf(state()) === from
    if (isHere) {
      // It stays where you decided, also when it is another view's now.
      show(row)
      set({
        back: lead.leadId,
        notes: { ...state().notes, [lead.leadId]: { kind: outcome.kind, to } },
      })
    } else if (outcome.kind === "silent")
      say.tell("No answer from Driftnet", `${name} may be ${word} already.`)
    else say.tell(`Not ${word}`, name)
    set({ overview: moved(state().overview, to, status) })
  }

  async function undo() {
    const move = last
    if (!move) return
    const { lead, to, from } = move
    const { name, status: was } = lead
    if (state().offline)
      return say.done("Undo needs a connection", name, () => void undo())
    last = undefined
    if (state().leaving?.leadId === lead.leadId) stopFolding()
    say.close()
    set({
      back: lead.leadId,
      overview: moved(state().overview, to, was),
    })
    // Its days start again.
    put({ ...lead, leavesAt: null }, from)
    if (state().rows?.some(({ leadId }) => leadId === lead.leadId))
      set({ focus: { field: rowOf(lead.leadId) } })
    const outcome = await send({ ...move, to: was, isUndo: true })
    if (!outcome || outcome.kind === "signed-out") return
    if (outcome.kind === "done") return
    if (outcome.kind === "gone") return gone(move)
    // It is what it was before Undo, or what another device made of it.
    const { version, status } = outcome
    set({ overview: moved(state().overview, was, status) })
    put(as({ ...lead, version }, status), from)
    if (outcome.kind === "changed")
      return say.tell("It changed on another device", name)
    const why =
      outcome.kind === "silent"
        ? "No answer from Driftnet"
        : "Undo didn’t reach Driftnet"
    // Something else was decided since: Undo is for that one.
    if (last) return say.tell(why, name)
    // The counts go on from what the list shows.
    last = { ...move, to: status, known: outcome }
    say.done(why, name, () => void undo())
  }

  return {
    decide,
    undo,
    /** To ask when a list comes: is it as old as it was then? Our server may
     *  have read it before a move that waited already. */
    asking() {
      const before = made
      const waited = new Set(moves.keys())
      return {
        isAsItIs: () => waited.size === 0 && before === made,
        /** One lead of it isn't. */
        hasMoved: (leadId: string) =>
          waited.has(leadId) ||
          moves.has(leadId) ||
          (movedAt.get(leadId) ?? 0) > before,
      }
    },
    /** What another device did is said on the row, which stays for that. */
    withNotes(rows: LeadRow[]): LeadRow[] {
      const { rows: before, notes } = state()
      const isThere = new Set<string>(rows.map(({ leadId }) => leadId))
      const said = (before ?? []).filter(
        ({ leadId }) =>
          notes[leadId]?.kind === "changed" && !isThere.has(leadId)
      )
      return said.length > 0 ? [...rows, ...said].toSorted(byAge) : rows
    },
    /** One came that isn't: it is read again, once there is an answer. */
    late(): Promise<boolean> | true {
      if (moves.size === 0) return again()
      isLate = true
      return true
    },
    /** Nobody has the list open any more. */
    leave() {
      last = undefined
      say.close()
      const { leaving } = state()
      if (!leaving) return
      stopFolding()
      drop(leaving.leadId)
    },
  }
}
