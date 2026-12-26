// The Leads tab (DN-69): one view of the leads, narrowed by a source and by
// words, page after page. What it looks like: lead-list.tsx.
import {
  apiOf,
  errorReporter,
  type Got,
  leaveSignedOut,
  listeners,
  type PageHost,
  type Refused,
  toReport,
  watchPage,
} from "#/modules/foundation/client"
import type {
  LeadOverview,
  LeadRow,
  leadsContract,
  LeadView,
} from "../../contract"
import { VIEWS } from "./words"

export const callApi = apiOf<typeof leadsContract>("leads", [])

/** What the address says, and its history entry: `words` can be a person's
 *  name, so they are in no address (SPEC-leads, Screens). */
export type Asked = { view: LeadView; sourceId: string; words: string }

export type LeadsState = Asked & {
  /** What is typed: `words` are the ones that were asked for. */
  typed: string
  /** The words are looked for in every view. */
  isEverywhere: boolean
  /** Null until they are here, newest first. */
  rows: LeadRow[] | null
  /** So many on top came while you read further down: not drawn yet. */
  unseen: number
  /** More came than one page has: the list as it is now, for when you ask
   *  for it. What you read stays. */
  held: { rows: LeadRow[]; nextCursor: string } | null
  overview: LeadOverview | null
  /** When they came: what "ago" counts from. */
  at: number
  /** The rows answer what was asked before. */
  stale: boolean
  /** They didn't come. `id` finds it in the log, once it is there. */
  failed: { id: string | null } | null
  /** There are more, but not to ask for: of a search through every view. */
  hasRest: boolean
  nextCursor: string | null
  more: "idle" | "busy" | "failed"
  offline: boolean
  /** Where the focus goes: a new object each time it has to go there. */
  focus: { field: string } | null
}

const START: LeadsState = {
  view: "new",
  sourceId: "",
  words: "",
  typed: "",
  isEverywhere: false,
  rows: null,
  unseen: 0,
  held: null,
  overview: null,
  at: 0,
  stale: false,
  failed: null,
  hasRest: false,
  nextCursor: null,
  more: "idle",
  offline: false,
  focus: null,
}

export const LIST = "leads-list"
export const SEARCH = "leads-search"
export const TRY_AGAIN = "leads-again"
/** Where the next ones come, and its button when they didn't. */
export const END = "leads-end"
export const MORE = "leads-more"
export const rowOf = (leadId: string) => `lead-${leadId}`

const PAGE = 25
const MOST = 100
/** After the last letter. */
export const TYPING_MS = 250
/** From here on a new lead on top would move what you read. */
const DOWN = 120

type Place = Pick<LeadRow, "createdAt" | "leadId">
/** Newest first, as our server sorts them. */
const byAge = (a: Place, b: Place) =>
  b.createdAt.getTime() - a.createdAt.getTime() ||
  (a.leadId < b.leadId ? 1 : -1)
const isOlder = (row: Place, than: Place) =>
  row.leadId !== than.leadId && byAge(row, than) > 0

type Host = PageHost & {
  scrollY?: number
  scrollTo?: (options: { top: number }) => void
}
type Shown = Pick<LeadsState, "nextCursor" | "hasRest"> & { rows: LeadRow[] }

export type LeadsPage = ReturnType<typeof leadsPage>

export function leadsPage({
  api = callApi,
  report = errorReporter.report,
}: {
  api?: typeof callApi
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
  /** While what is typed is not asked for yet. */
  let typing: ReturnType<typeof setTimeout> | undefined
  const { subscribe, tell } = listeners()
  const set = (next: Partial<LeadsState>) => {
    state = { ...state, ...next }
    tell()
  }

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
    return { kind: "done", value: { rows, nextCursor: null, hasRest } }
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
    const older = last ? now.filter((row) => isOlder(row, last)) : []
    return {
      kind: "done",
      value: {
        rows: [...items, ...older],
        nextCursor: older.length ? state.nextCursor : nextCursor,
        hasRest: false,
      },
    }
  }

  /** The list as it is now, without moving what is on the screen. */
  function shownWith(next: Shown): Partial<LeadsState> {
    const top = state.rows?.[state.unseen]
    const isReading = top && !state.stale && (host?.scrollY ?? 0) > DOWN
    if (!isReading) return { ...next, unseen: 0, held: null }
    const at = next.rows.findIndex((row) => !isOlder(top, row))
    // None of them reaches down to it, and there are more.
    const { rows, nextCursor } = next
    if (at < 0 && nextCursor) return { held: { rows, nextCursor } }
    return { ...next, unseen: Math.max(0, at), held: null }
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
      loads += 1
      leaveSignedOut(host)
      return true
    }
    if (shown.kind === "done" && (!overview || overview.kind === "done")) {
      set({
        ...shownWith(shown.value),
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
    return { isEverywhere, ...next, rows, unseen: 0, held: null, stale }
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

  /** This view by its name, while all of them are searched. */
  const onlyHere = () =>
    state.isEverywhere ? ask({ isEverywhere: false }) : undefined

  async function showMore() {
    const { nextCursor, more, stale, offline, view } = state
    if (!nextCursor || more === "busy" || stale || offline) return
    const mine = loads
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
    const isThere = new Set<string>(rows.map(({ leadId }) => leadId))
    const next = got.value.items.filter(({ leadId }) => !isThere.has(leadId))
    const [first] = next
    set({
      ...(isAgain && first && { focus: { field: rowOf(first.leadId) } }),
      rows: [...rows, ...next],
      nextCursor: got.value.nextCursor,
      more: "idle",
    })
  }

  /** The new ones that waited on top. */
  function showNew() {
    set({ ...state.held, held: null, unseen: 0, focus: { field: LIST } })
    host?.scrollTo?.({ top: 0 })
  }

  /** After a load that failed. Its button goes, so the focus has to. */
  async function tryAgain() {
    set({ failed: null })
    toList()
    await load()
  }

  function watch(on: Host) {
    watchers += 1
    host = on
    const stop = watchPage(on, {
      offline: (offline) => set({ offline }),
      // One of its own: the other's goes when that one does.
      look: () => look(),
    })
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
      set({
        typed: state.words,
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
    watch,
    open,
    search,
    clearSearch,
    everywhere,
    onlyHere,
    toList,
    showMore,
    showNew,
    tryAgain,
    /** What a tap starts, and doesn't wait for. */
    on: {
      clearSearch: () => void clearSearch(),
      everywhere: () => void everywhere(),
      onlyHere: () => void onlyHere(),
      showMore: () => void showMore(),
      tryAgain: () => void tryAgain(),
    },
  }
}

/** The list keeps its leads while you look at one of them, or at another tab. */
export const theLeads = leadsPage()
