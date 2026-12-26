// A lead's own page (DN-73): the lead, what was found, and what happened to
// it, the older ones page after page. What it looks like: lead-screen.tsx.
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
import type {
  LeadEvent,
  LeadId,
  LeadPage as Lead,
  ShownSighting,
} from "../../contract"
import { callApi } from "../list/state"
import { isShown } from "./words"

/** Where the focus can go. The first is the id of every screen's h1. */
export const NAME = "screen-name"
export const TRY_AGAIN = "lead-try-again"
export const SIGHTINGS = "lead-sightings"
export const HISTORY = "lead-history"

/** One of its lists, newest first. */
type Listed<T> = {
  /** Null until they are here. */
  items: T[] | null
  nextCursor: string | null
  more: "idle" | "busy" | "failed"
}
type Page<T> = { items: T[]; nextCursor: string | null }

export type LeadPageState = {
  /** Null until it is here. */
  lead: Lead | null
  sightings: Listed<ShownSighting>
  events: Listed<LeadEvent>
  /** Deleted, forgotten, or never there. */
  isGone: boolean
  /** It didn't come. `id` finds it in the log, once it is there. */
  failed: { id: string | null } | null
  offline: boolean
  /** When it came: what "ago" counts from. */
  at: number
  /** You read that the address is of one that was joined into it. */
  isOldRead: boolean
  /** The button that was tapped is gone: where the focus goes instead. */
  focus: { field: string } | null
}

const NONE = { items: null, nextCursor: null, more: "idle" } as const
const START: LeadPageState = {
  lead: null,
  sightings: NONE,
  events: NONE,
  isGone: false,
  failed: null,
  offline: false,
  at: 0,
  isOldRead: false,
  focus: null,
}

/** The newest ones, before the older ones that are there already: only if
 *  nothing can be missing in between. */
function withOlder<T>(
  before: Listed<T>,
  page: Page<T>,
  idOf: (item: T) => string
): Listed<T> {
  const last = page.items.at(-1)
  // A page without a next one is all there is.
  const old = (page.nextCursor && before.items) || []
  const at = last ? old.findIndex((item) => idOf(item) === idOf(last)) : -1
  const older = at < 0 ? [] : old.slice(at + 1)
  return {
    items: [...page.items, ...older],
    nextCursor: older.length > 0 ? before.nextCursor : page.nextCursor,
    more: before.more === "busy" ? "busy" : "idle",
  }
}
const sightingId = (one: ShownSighting): string => one.sightingId
const eventId = (one: LeadEvent): string => one.eventId

/** Another lead joined in, or taken apart: its older ones are among ours. */
const isMadeOf = ({ leadId, joined }: Lead) =>
  [leadId, ...joined.map((one) => one.leadId)].join()

export type LeadPage = ReturnType<typeof leadPage>

export function leadPage({
  leadId: asked,
  api = callApi,
  report = errorReporter.report,
}: {
  /** What the address says. */
  leadId: string
  api?: typeof callApi
  report?: typeof errorReporter.report
}) {
  let state = START
  let host: PageHost | undefined
  /** The last time it was asked for: an older answer is late. */
  let loads = 0
  /** The one that is on its way. */
  let awaited = 0
  const leadId = asked as LeadId
  const { subscribe, tell } = listeners()
  const set = (next: Partial<LeadPageState>) => {
    state = { ...state, ...next }
    tell()
  }

  const readEvents = (cursor?: string) =>
    api((ours) => ours.lead.timeline({ leadId, ...(cursor && { cursor }) }))
  const readSightings = (cursor?: string) =>
    api((ours) => ours.lead.sightings({ leadId, ...(cursor && { cursor }) }))

  async function failed(focus: LeadPageState["focus"]) {
    const fail = { id: null }
    set({ failed: fail, focus })
    // Without a connection there is nothing wrong on our side.
    if (state.offline) return
    const error = new Error("A lead didn't load")
    const id = await report(toReport("boundary", error, "/leads/$leadId"))
    if (id && state.failed === fail) set({ failed: { id } })
  }

  /** Whether all of it came. `isAsked`: by a button that is gone by now. */
  async function load(isAsked = false): Promise<boolean> {
    const mine = ++loads
    awaited = mine
    const [got, happened] = await Promise.all([
      api((ours) => ours.lead.get({ leadId })),
      readEvents(),
    ])
    // Another one takes over, or nobody waits any more.
    if (mine !== loads) return true
    awaited = 0
    const isEmpty = state.lead === null && !state.isGone
    const focus = isAsked ? { field: TRY_AGAIN } : state.focus
    switch (got.kind) {
      case "done":
        show(got.value, happened)
        return happened.kind === "done"
      case "signed-out":
        // Words that wait somewhere can keep the page here.
        if (!leaveSignedOut(host) && isEmpty)
          set({ failed: { id: null }, focus })
        return true
      // An address that is no id was never a lead's either.
      case "missing":
      case "wrong":
        set({ ...START, offline: state.offline, isGone: true })
        return true
      default:
        // What is there already stays.
        if (isEmpty) await failed(focus)
        return false
    }
  }

  function show(lead: Lead, happened: Got<Page<LeadEvent>> | Refused) {
    const isSame = state.lead && isMadeOf(state.lead) === isMadeOf(lead)
    const { sightings, events } = isSame ? state : START
    set({
      lead,
      sightings: withOlder(sightings, lead.sightings, sightingId),
      events:
        happened.kind === "done"
          ? withOlder(events, happened.value, eventId)
          : state.events.items
            ? state.events
            : { ...NONE, more: "failed" },
      isGone: false,
      failed: null,
      at: Date.now(),
    })
  }

  /** The older ones, or the first ones when those didn't come. */
  async function more<T>(
    list: () => Listed<T>,
    read: (cursor?: string) => Promise<Got<Page<T>> | Refused>,
    change: (next: Partial<Listed<T>>) => void,
    /** The first of these that can have the focus. */
    fieldOf: (items: T[]) => string
  ) {
    const { items, nextCursor, more: now } = list()
    if (now === "busy" || state.offline) return
    if (items && !nextCursor) return
    change({ more: "busy" })
    const got = await read(nextCursor ?? undefined)
    if (got.kind === "signed-out") {
      change({ more: "idle" })
      return void leaveSignedOut(host)
    }
    const before = list()
    // Read again meanwhile, it ends somewhere else.
    if (before.nextCursor !== nextCursor || !before.items !== !items)
      return change({ more: "idle" })
    if (got.kind !== "done") return change({ more: "failed" })
    const { items: older, nextCursor: next } = got.value
    change({
      items: [...(before.items ?? []), ...older],
      nextCursor: next,
      more: "idle",
    })
    if (!next || !items) set({ focus: { field: fieldOf(items ? older : []) } })
  }

  const showMore = (which: "sightings" | "events") =>
    which === "events"
      ? more(
          () => state.events,
          readEvents,
          (next) => set({ events: { ...state.events, ...next } }),
          ([first]) => first?.eventId ?? HISTORY
        )
      : more(
          () => state.sightings,
          readSightings,
          (next) => set({ sightings: { ...state.sightings, ...next } }),
          (older) => older.find(isShown)?.sightingId ?? SIGHTINGS
        )

  /** Not while nobody looks: a database that is asked never sleeps. */
  async function look(): Promise<boolean> {
    const isSeen = host?.document.visibilityState === "visible"
    const isThere = state.lead !== null || state.isGone
    if (!isSeen || (state.offline && isThere)) return true
    return load()
  }

  /** After something the owner did here: what is still on its way to us was
   *  read before that, so it is read once more. */
  function change(next: (lead: Lead) => Lead) {
    if (!state.lead) return
    set({ lead: next(state.lead) })
    if (awaited === loads) void load()
  }

  function tryAgain() {
    const isAsked = state.failed !== null
    set({ failed: null, ...(isAsked && { focus: { field: NAME } }) })
    return load(isAsked)
  }

  function watch(on: PageHost) {
    host = on
    const stop = watchPage(on, { offline: (offline) => set({ offline }), look })
    return () => {
      stop()
      host = undefined
      // What still comes is for nobody.
      loads += 1
    }
  }

  return {
    /** For its parts, which ask for more than the page itself. */
    api,
    state: () => state,
    subscribe,
    watch,
    tryAgain,
    change,
    signedOut: () => void leaveSignedOut(host),
    /** What a tap starts, and doesn't wait for. */
    on: {
      tryAgain: () => void tryAgain(),
      olderSightings: () => void showMore("sightings"),
      olderEvents: () => void showMore("events"),
      oldRead: () => set({ isOldRead: true, focus: { field: NAME } }),
    },
  }
}
