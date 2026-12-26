// The Leads tab (DN-69): one view of the leads, narrowed by a source and by
// words, page after page. What it looks like: lead-list.tsx.
import {
  errorReporter,
  type Got,
  leaveSignedOut,
  listeners,
  type PageHost,
  type Refused,
  toReport,
  watchPage,
} from "#/modules/foundation/client"
import type { FirstLeads, LeadRow, LeadView } from "../../contract"
import { decisions, stillSaid } from "./decide"
import {
  ADD,
  byAge,
  END,
  isOlder,
  LIST,
  MOST_WORDS,
  MORE,
  rowOf,
  SEARCH,
  TRY_AGAIN,
} from "./places"
import { type Say, sayInToast } from "./says"
import { type Asked, callApi, type LeadsState, START, startOf } from "./state"
import { VIEWS } from "./words"

export { type Asked, callApi, type LeadsState } from "./state"

export { END, LIST, MORE, rowOf, SEARCH, TRY_AGAIN }

const PAGE = 25
const MOST = 100
/** After the last letter. */
export const TYPING_MS = 250
/** What the page brought is as new as the page, for so long. */
const YOUNG_MS = 30_000
/** From here on a new lead on top would move what you read. */
const DOWN = 120

type Host = PageHost & {
  scrollY?: number
  scrollTo?: (options: { top: number }) => void
}
type Shown = Pick<LeadsState, "nextCursor" | "end" | "hasRest"> & {
  rows: LeadRow[]
}
const idOf = ({ leadId }: LeadRow): string => leadId

export type LeadsPage = ReturnType<typeof leadsPage>

export function leadsPage({
  api = callApi,
  report = errorReporter.report,
  say = sayInToast,
}: {
  api?: typeof callApi
  say?: Say
  report?: typeof errorReporter.report
} = {}) {
  let state = START
  let host: Host | undefined
  /** Its screens: while a finger swipes to the tab there are two for a
   *  moment, and the first one to go mustn't take the other's answers. */
  let watchers = 0
  /** The last time it was asked what to show: an older answer is late. */
  let loads = 0
  /** The button that asked is gone, and the focus waits on the list. */
  let isGone = false
  /** The page brought the rows just now, and nobody has watched them yet. */
  let isBrought = false
  /** While what is typed is not asked for yet. */
  let typing: ReturnType<typeof setTimeout> | undefined
  const { subscribe, tell } = listeners()
  const set = (next: Partial<LeadsState>) => {
    state = { ...state, ...next }
    tell()
  }

  const signedOut = () => {
    loads += 1
    leaveSignedOut(host)
  }
  const deciding = decisions({
    state: () => state,
    set,
    api,
    say,
    again: async () => (host ? load(true) : true),
    isOpen: () => host !== undefined,
    signedOut,
  })

  const read = (
    view: LeadView,
    page: { limit: number; cursor?: string }
  ): Promise<Got<{ items: LeadRow[]; nextCursor: string | null }> | Refused> =>
    api((ours) =>
      ours.lead.list({
        ...page,
        view,
        ...(state.words && { search: state.words }),
        ...(state.sourceId && { sourceId: state.sourceId }),
      })
    )

  /** What is typed and not asked for yet: whoever asks now, asks for that. */
  function typedNow(): string | undefined {
    if (typing === undefined) return undefined
    clearTimeout(typing)
    typing = undefined
    return state.typed.trim()
  }

  /** The newest of each view, as one list. */
  async function readEverywhere(): Promise<Got<Shown> | Refused> {
    const all = await Promise.all(
      VIEWS.map(({ view }) => read(view, { limit: MOST }))
    )
    // Who moved to another view between two answers is in both.
    const found = new Map<string, LeadRow>()
    let hasRest = false
    for (const got of all) {
      if (got.kind !== "done") return got
      for (const row of got.value.items)
        if (row.version >= (found.get(row.leadId)?.version ?? 0))
          found.set(row.leadId, row)
      hasRest ||= got.value.nextCursor !== null
    }
    const rows = [...found.values()].toSorted(byAge)
    return {
      kind: "done",
      value: { rows, nextCursor: null, end: null, hasRest },
    }
  }

  /** The newest ones, in front of the older ones that are there already. */
  async function readView(): Promise<Got<Shown> | Refused> {
    const old = state.stale ? [] : (state.rows ?? [])
    const got = await read(state.view, {
      limit: Math.min(MOST, Math.max(PAGE, old.length)),
    })
    if (got.kind !== "done") return got
    const { items, nextCursor } = got.value
    const last = items.at(-1)
    const isThere = new Set<string>(items.map(({ leadId }) => leadId))
    // Only if nothing can be missing in between.
    const joins = nextCursor && old.some(({ leadId }) => isThere.has(leadId))
    // By now there may be more of them than when it was asked.
    const now = joins ? (state.rows ?? []) : []
    // One that stays for its note is of no page.
    const isOfPage = (row: LeadRow) =>
      state.notes[row.leadId]?.kind !== "changed"
    const older = last
      ? now.filter((row) => isOlder(row, last) && isOfPage(row))
      : []
    return {
      kind: "done",
      value: {
        rows: [...items, ...older],
        nextCursor: older.length ? state.nextCursor : nextCursor,
        end: older.length ? state.end : (last ?? null),
        hasRest: false,
      },
    }
  }

  /** The list as it is now, without moving what is on the screen. */
  function shownWith(next: Shown): Partial<LeadsState> {
    const top = state.rows?.[state.unseen]
    const isReading = top && !state.stale && (host?.scrollY ?? 0) > DOWN
    const isDown = (row: LeadRow) => !top || !isOlder(top, row)
    const { nextCursor, end } = next
    // None of them reaches down to it, and there are more.
    if (isReading && nextCursor && !next.rows.some(isDown))
      return { held: { rows: next.rows, nextCursor, end } }
    const rows = state.stale ? next.rows : deciding.withNotes(next.rows)
    const unseen = isReading ? Math.max(0, rows.findIndex(isDown)) : 0
    return { ...next, rows, unseen, held: null }
  }

  async function failed() {
    const fail = { id: null }
    // Where the list was is a card now.
    const focus = isGone ? { field: TRY_AGAIN } : state.focus
    isGone = false
    set({ failed: fail, rows: null, stale: false, focus })
    // Without a connection there is nothing wrong on our side.
    if (state.offline) return
    const error = new Error("The leads didn't load")
    const route = host?.location.pathname ?? "/leads"
    const id = await report(toReport("boundary", error, route))
    if (id && state.failed === fail) set({ failed: { id } })
  }

  /** Whether they came. `withCounts`: ask for those as well. */
  async function load(withCounts = state.overview === null): Promise<boolean> {
    const mine = ++loads
    const { isAsItIs } = deciding.asking()
    const words = typedNow() ?? state.words
    set({
      failed: null,
      more: "idle",
      ...(words !== state.words && another({ words })),
    })
    const [overview, shown] = await Promise.all([
      withCounts ? api((ours) => ours.lead.overview()) : null,
      state.isEverywhere ? readEverywhere() : readView(),
    ])
    // Another one takes over.
    if (mine !== loads) return true
    if ([overview?.kind, shown.kind].includes("signed-out")) {
      signedOut()
      return true
    }
    if (shown.kind === "done" && (!overview || overview.kind === "done")) {
      if (!isAsItIs()) return deciding.late()
      const next = shownWith(shown.value)
      set({
        ...next,
        notes: stillSaid(state, next.rows ?? state.rows ?? []),
        // What folds away was one of the list before.
        ...(state.stale && { leaving: null }),
        overview: overview?.value ?? state.overview,
        at: Date.now(),
        stale: false,
      })
      isGone = false
      return true
    }
    // What is there already stays, unless it answers another question.
    if (state.rows === null || state.stale) await failed()
    return false
  }

  /** Not while nobody looks: a database that is asked never sleeps. */
  async function look(): Promise<boolean> {
    const isSeen = host?.document.visibilityState === "visible"
    if (!isSeen || (state.offline && state.rows !== null)) return true
    return load(true)
  }

  /** Another question: the rows on the screen stay, pale, until its answer
   *  is here. */
  function another(next: Partial<LeadsState>): Partial<LeadsState> {
    const rows = host ? state.rows : null
    const isEverywhere = state.isEverywhere && next.words !== ""
    const stale = rows !== null
    const isNew = { unseen: 0, held: null, notes: {}, back: null }
    return { isEverywhere, ...next, ...isNew, rows, stale }
  }

  function ask(next: Partial<LeadsState>) {
    set(another(next))
    return host ? load() : undefined
  }

  /** What the address says now. */
  function open({ view, sourceId, words: before }: Asked) {
    const typed = typedNow()
    const words = typed ?? before
    const isSame =
      view === state.view &&
      sourceId === state.sourceId &&
      words === state.words
    if (isSame) return undefined
    // Another view is asked for by its name: no longer all of them.
    const isEverywhere =
      state.isEverywhere && view === state.view && words === state.words
    return ask({
      view,
      sourceId,
      words,
      typed: typed === undefined ? words : state.typed,
      isEverywhere,
    })
  }

  function search(typed: string) {
    set({ typed })
    // The pause starts again.
    typedNow()
    const words = typed.trim()
    if (words === state.words) return undefined
    // Nothing to wait for when they are gone.
    if (words === "") return ask({ words })
    typing = setTimeout(() => void load(), TYPING_MS)
    return undefined
  }

  const clearSearch = () => {
    set({ focus: { field: SEARCH } })
    return search("")
  }

  /** For what goes away when it is used. */
  function toList() {
    isGone = true
    set({ focus: { field: LIST } })
  }

  const everywhere = () => {
    toList()
    return ask({ isEverywhere: true })
  }

  /** In every view, whatever was asked for before. */
  function find(text: string) {
    // No half of a character at its end.
    const words = text.slice(0, MOST_WORDS).replace(/\p{Cs}$/u, "")
    toList()
    typedNow()
    return ask({ words, typed: words, sourceId: "", isEverywhere: true })
  }

  /** One was added. With the first one the button is another one. */
  async function readAgain() {
    await load(true)
    set({ focus: { field: ADD, isIfLost: true } })
  }

  /** This view by its name, while all of them are searched. */
  const onlyHere = () =>
    state.isEverywhere ? ask({ isEverywhere: false }) : undefined

  async function showMore() {
    const { nextCursor, more, stale, offline, view } = state
    if (!nextCursor || more === "busy" || stale || offline) return
    const mine = loads
    const { hasMoved, isAsItIs } = deciding.asking()
    // Its button goes, so the focus has to.
    const isAgain = more === "failed"
    set({ more: "busy", ...(isAgain && { focus: { field: END } }) })
    const got = await read(view, { limit: PAGE, cursor: nextCursor })
    if (mine !== loads) return
    if (got.kind === "signed-out") return void leaveSignedOut(host)
    // A look was answered meanwhile, and the list has another end.
    if (state.nextCursor !== nextCursor) return set({ more: "idle" })
    if (got.kind !== "done")
      return set({
        more: "failed",
        ...(isAgain && { focus: { field: MORE } }),
      })
    const rows = state.rows ?? []
    const { items } = got.value
    const isThere = new Set(rows.map(idOf))
    const next = items.filter(
      ({ leadId }) => !isThere.has(leadId) && !hasMoved(leadId)
    )
    const [first] = next
    set({
      ...(isAgain && first && { focus: { field: rowOf(first.leadId) } }),
      rows: [...rows, ...next].toSorted(byAge),
      nextCursor: got.value.nextCursor,
      end: items.at(-1) ?? state.end,
      more: "idle",
    })
    // One that is back by now may be missing.
    if (!isAsItIs()) void deciding.late()
  }

  /** The new ones that waited on top. */
  function showNew() {
    const { held } = state
    set({
      ...(held && { ...held, rows: deciding.withNotes(held.rows) }),
      held: null,
      unseen: 0,
      focus: { field: LIST },
    })
    host?.scrollTo?.({ top: 0 })
  }

  /** After a load that failed. Its button goes, so the focus has to. */
  async function tryAgain() {
    set({ failed: null })
    toList()
    await load()
  }

  /** Only at the very start: the router shows the same ones again on the way
   *  back, and by then they are old. */
  function begin(first: FirstLeads) {
    if (state.rows !== null || loads > 0) return
    // Since the page was asked for: you can leave it before they are drawn.
    isBrought = performance.now() < YOUNG_MS
    set(startOf(first))
  }

  function watch(on: Host) {
    watchers += 1
    host = on
    // Not asked for again right away.
    let isNew = isBrought && state.rows !== null
    isBrought = false
    const stop = watchPage(on, {
      offline: (offline) => set({ offline }),
      // One of its own: the other's goes when that one does.
      look: async () => isNew || look(),
    })
    isNew = false
    return () => {
      stop()
      watchers -= 1
      if (watchers > 0) return
      host = undefined
      isGone = false
      typedNow()
      // What still comes is for nobody. The list itself stays, for when you
      // come back to it.
      loads += 1
      deciding.leave()
      set({
        typed: state.words,
        notes: {},
        back: null,
        unseen: 0,
        held: null,
        focus: null,
        failed: null,
        more: "idle",
      })
    }
  }

  return {
    state: () => state,
    subscribe,
    begin,
    watch,
    open,
    search,
    clearSearch,
    everywhere,
    onlyHere,
    find,
    readAgain,
    toList,
    showMore,
    showNew,
    tryAgain,
    decide: deciding.decide,
    undo: deciding.undo,
    /** What a tap starts, and doesn't wait for. */
    on: {
      clearSearch: () => void clearSearch(),
      everywhere: () => void everywhere(),
      onlyHere: () => void onlyHere(),
      find: (words: string) => void find(words),
      readAgain: () => void readAgain(),
      showMore: () => void showMore(),
      tryAgain: () => void tryAgain(),
      typed: ({ target }: { target: { value: string } }) =>
        void search(target.value),
    },
  }
}

/** The list keeps its leads while you look at one of them, or at another tab. */
export const theLeads = leadsPage()
