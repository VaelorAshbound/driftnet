// One section of Settings: what is typed, what our server has, and saving it
// (DN-22). Its looks: section-form.tsx.
import { FormApi, revalidateLogic } from "@tanstack/react-form"
import { signInFor } from "#/lib/sign-in-page"
import { type Refused, tooManyTries } from "../auth-call"
import { type PageHost, watchPage } from "../page-watch"
import { callApi, type Got } from "../rpc-call"
import { isFull, problems } from "./checks"
import {
  type Draft,
  draftOf,
  newOffer,
  type OfferDraft,
  type Stored,
  valueOf,
} from "./draft"
import type { SectionId } from "./sections"
import {
  MAIN,
  type SettingsList,
  settingsList,
  TRY_AGAIN,
} from "./settings-list-page"
import { differences } from "./words"

export const STATUS = "settings-status"
export const CONFLICT = "settings-conflict"
export const ADD = "offer-add"
export const idOf = {
  field: (name: string) => `field-${name}`,
  remove: (offerId: string) => `remove-${offerId}`,
  undo: (offerId: string) => `undo-${offerId}`,
  up: (offerId: string) => `up-${offerId}`,
  down: (offerId: string) => `down-${offerId}`,
}

export type SectionState = {
  /** What our server has is in the form. */
  loaded: boolean
  failed: boolean
  offline: boolean
  busy: boolean
  /** What came of the last thing you did. The focus goes to it, which reads
   *  it out: the button is gone, or the field you pressed Enter in was off
   *  for a while. `signIn`: where to, first. */
  said: { text: string; isError: boolean; signIn?: string } | null
  /** What moved, read out. */
  told: string
  /** Another device saved this section since it was loaded. */
  conflict: { theirs: Draft; version: number } | null
  focus: { field: string } | null
  /** How often Save found something to change: each time the focus goes to
   *  the first of it. */
  invalid: number
}

const START: SectionState = {
  loaded: false,
  failed: false,
  offline: false,
  busy: false,
  said: null,
  told: "",
  conflict: null,
  focus: null,
  invalid: 0,
}

function words(no: Refused): string {
  switch (no.kind) {
    case "wrong":
      return "Driftnet can’t save it like this. Check the fields."
    case "limited":
      return tooManyTries(Math.ceil(no.seconds / 60))
    default:
      return "It wasn’t saved. Try again."
  }
}

const formOf = (id: SectionId, defaultValues: Draft) =>
  new FormApi({
    defaultValues,
    // No message before the first Save, then as you type.
    validationLogic: revalidateLogic(),
    validators: {
      onDynamic: ({ value }: { value: Draft }) => {
        const fields = problems(id, value)
        return Object.keys(fields).length > 0 ? { fields } : undefined
      },
    },
  })
export type SectionFormApi = ReturnType<typeof formOf>

type Row = { value: Stored[SectionId] | null; version: number }

export type SectionPage = ReturnType<typeof sectionPage>

/** A button's: its value is the offer's id. */
type Pressed = { currentTarget: { value: string } }
/** A field's: it is called what the form calls it. */
type Typed = { currentTarget: { name: string; value: string } }
type Flipped = { currentTarget: { name: string; checked: boolean } }

/** After a Save that found something to change, the `nth`. */
export function focusInvalid(
  nth: number,
  page: { querySelector(selector: string): { focus(): void } | null }
) {
  if (nth > 0) page.querySelector('[aria-invalid="true"]')?.focus()
}

export function sectionPage(
  id: SectionId,
  {
    api = callApi,
    list = settingsList,
  }: { api?: typeof callApi; list?: SettingsList } = {}
) {
  const known = id === "legal" ? null : (list.state().settings?.[id] ?? null)
  let version = known?.version ?? 0
  let state: SectionState = known ? { ...START, loaded: true } : START
  const form = formOf(id, draftOf(id, known?.value ?? null))
  let host: PageHost | undefined
  /** The last time it was asked what to show: an older answer is late. */
  let loads = 0
  const listeners = new Set<() => void>()
  const set = (next: Partial<SectionState>) => {
    state = { ...state, ...next }
    for (const listener of listeners) listener()
  }

  const isDirty = () => !form.state.isDefaultValue

  /** Nobody is signed in any more, and nothing is typed: the same way out as
   *  session-watch.ts. */
  function leave() {
    loads += 1
    const { pathname = "/", search = "" } = host?.location ?? {}
    host?.location.replace(signInFor(`${pathname}${search}`, "signed-out"))
  }

  async function read(): Promise<Got<Row> | Refused> {
    if (id === "legal") {
      // The preview shows the others.
      void api((ours) => ours.settings.get()).then((others) => {
        if (others.kind === "done") list.put(others.value)
      })
      const got = await api((ours) => ours.legal.get())
      if (got.kind !== "done") return got
      const { legalName, version: now } = got.value
      const value = legalName === null ? null : { legalName }
      return { kind: "done", value: { value, version: now } }
    }
    const got = await api((ours) => ours.settings.get())
    if (got.kind !== "done") return got
    list.put(got.value)
    return { kind: "done", value: got.value[id] }
  }

  const write = (draft: Draft) =>
    api((ours) =>
      id === "legal"
        ? ours.legal.update({
            ...valueOf(id, draft),
            expectedVersion: version,
          })
        : ours.settings.update({
            section: id,
            patch: valueOf(id, draft),
            expectedVersion: version,
          } as Parameters<typeof ours.settings.update>[0])
    )

  /** Now that is what our server has. */
  function settle(draft: Draft, now: number) {
    version = now
    form.reset(draft)
  }

  /** Whether it came. What you typed is never replaced: if it changed on our
   *  server meanwhile, Save says so. */
  async function load(): Promise<boolean> {
    if (state.busy || state.conflict || (state.loaded && isDirty())) return true
    const mine = ++loads
    set({ failed: false })
    const got = await read()
    // Another one takes over, or you started to type.
    if (mine !== loads || (state.loaded && isDirty())) return true
    if (got.kind === "signed-out") {
      leave()
      return true
    }
    if (got.kind !== "done") {
      set({ failed: !state.loaded })
      return false
    }
    settle(draftOf(id, got.value.value), got.value.version)
    set({ loaded: true })
    return true
  }

  /** After a load that failed. Its button goes, so the focus has to. */
  async function tryAgain() {
    await load()
    set({ focus: { field: state.failed ? TRY_AGAIN : MAIN } })
  }

  function saved(draft: Draft, now: number) {
    const value = valueOf(id, draft)
    settle(draftOf(id, value), now)
    list.saved(id, value, now)
    set({
      busy: false,
      said: { text: "Saved", isError: false },
      focus: { field: STATUS },
    })
  }

  const refused = (text: string, signIn?: string) =>
    set({
      busy: false,
      said: { text, isError: true, ...(signIn && { signIn }) },
      focus: { field: STATUS },
    })

  /** Not to the sign-in page from here: what you typed would be gone. */
  const signedOut = () =>
    refused(
      "You’re signed out. Sign in in another tab, then save again.",
      signInFor()
    )

  /** Another device was faster. What it saved is asked for: an error never
   *  carries what somebody typed. */
  async function compare(draft: Draft) {
    const got = await read()
    if (got.kind === "signed-out") return signedOut()
    if (got.kind !== "done")
      return refused(
        "This section changed on another device, and that didn’t load. Try again."
      )
    const theirs = draftOf(id, got.value.value)
    const same = draftOf(id, valueOf(id, draft))
    // Its answer was lost on the way: that other device was this one.
    if (differences(id, theirs, same).length === 0)
      return saved(draft, got.value.version)
    set({
      busy: false,
      conflict: { theirs, version: got.value.version },
      focus: { field: CONFLICT },
    })
  }

  const isStopped = () => state.busy || state.offline || !state.loaded

  async function save() {
    if (isStopped() || state.conflict) return
    set({ busy: true, said: null, focus: null })
    // An answer that is on its way would come too late.
    loads += 1
    await form.handleSubmit()
    if (!form.state.isValid)
      return set({ busy: false, invalid: state.invalid + 1 })
    const draft = form.state.values
    const answer = await write(draft)
    if (answer.kind === "signed-out") return signedOut()
    if (answer.kind === "done") return saved(draft, answer.value.version)
    if (answer.kind === "conflict") return compare(draft)
    return refused(words(answer))
  }

  const good = (text: string) =>
    set({
      conflict: null,
      said: { text, isError: false },
      focus: { field: STATUS },
    })

  function discard() {
    if (state.busy) return
    form.reset()
    good("Back to what was saved.")
  }

  function useTheirs() {
    if (!state.conflict || state.busy) return
    const { theirs, version: now } = state.conflict
    settle(theirs, now)
    good("Now it is as on your other device.")
  }

  async function keepMine() {
    if (!state.conflict || isStopped()) return
    // On top of theirs: if it isn't saved after all, Discard goes back to
    // what our server has.
    const { theirs, version: now } = state.conflict
    const mine = form.state.values
    settle(theirs, now)
    form.setFieldValue("fields", mine.fields)
    form.setFieldValue("offers", mine.offers)
    set({ conflict: null })
    if (isDirty()) await save()
    else good("Saved")
  }

  // The offers. They are changed all at once: their messages go by their
  // place in the list, and are looked up anew.

  const offers = () => form.state.values.offers
  const nameOf = (offer?: OfferDraft) => offer?.name.trim() || "Offer"
  function put(next: OfferDraft[], told: string, field: string) {
    form.setFieldValue("offers", next)
    set({ told, said: null, focus: { field } })
  }

  function add() {
    if (state.busy || isFull(form.state.values)) return
    const field = idOf.field(`offers[${offers().length}].name`)
    put([...offers(), newOffer()], "", field)
  }

  function mark(offerId: string, isRemoved: boolean) {
    if (state.busy || (!isRemoved && isFull(form.state.values))) return
    const offer = offers().find((one) => one.offerId === offerId)
    put(
      offers().map((one) =>
        one.offerId === offerId ? { ...one, isRemoved } : one
      ),
      isRemoved
        ? `${nameOf(offer)} removed. Undo is in its place.`
        : `${nameOf(offer)} is back.`,
      isRemoved ? idOf.undo(offerId) : idOf.remove(offerId)
    )
  }

  function move(offerId: string, by: -1 | 1) {
    const next = [...offers()]
    const at = next.findIndex((one) => one.offerId === offerId)
    const [offer] = next.splice(at, 1)
    const to = at + by
    if (state.busy || !offer || to < 0 || to > next.length) return
    next.splice(to, 0, offer)
    const way = by < 0 ? "up" : "down"
    // The browser takes the focus off a row that changes its place.
    put(
      next,
      `${nameOf(offer)} moved ${way}, now number ${to + 1}.`,
      idOf[way](offerId)
    )
  }

  const on = {
    submit: (event: { preventDefault: () => void }) => {
      event.preventDefault()
      void save()
    },
    type: ({ currentTarget: { name, value } }: Typed) =>
      form.setFieldValue(name as "fields.x", value),
    flip: ({ currentTarget: { name, checked } }: Flipped) =>
      form.setFieldValue(name as "fields.x", checked ? "yes" : ""),
    tryAgain: () => void tryAgain(),
    keepMine: () => void keepMine(),
    remove: ({ currentTarget }: Pressed) => mark(currentTarget.value, true),
    undo: ({ currentTarget }: Pressed) => mark(currentTarget.value, false),
    up: ({ currentTarget }: Pressed) => move(currentTarget.value, -1),
    down: ({ currentTarget }: Pressed) => move(currentTarget.value, 1),
    /** The one this device is set to. */
    deviceZone: () => {
      if (state.busy) return
      const { timeZone } = new Intl.DateTimeFormat().resolvedOptions()
      form.setFieldValue("fields.timeZone", timeZone)
      set({ told: `Time zone: ${timeZone}.` })
    },
  }

  return {
    id,
    form,
    state: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    watch(on: PageHost) {
      host = on
      const unmount = form.mount()
      const stop = watchPage(on, {
        offline: (offline) => set({ offline }),
        look: load,
      })
      return () => {
        stop()
        unmount()
        loads += 1
        host = undefined
      }
    },
    /** Leaving would lose something. */
    isDirty,
    list,
    save,
    discard,
    useTheirs,
    keepMine,
    tryAgain,
    add,
    on,
  }
}
