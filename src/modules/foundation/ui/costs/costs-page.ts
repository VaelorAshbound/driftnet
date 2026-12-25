// What the Costs screen shows and does (DN-25). Its looks: costs-screen.tsx.
import { MAX_CAP_CENTS } from "#/lib/spend-cap"
import type { SpendSummary } from "../../contract"
import { type Refused, tooManyTries } from "../auth-call"
import { errorReporter, toReport } from "../error-reporting"
import { listeners } from "../listeners"
import { leaveSignedOut, type PageHost, watchPage } from "../page-watch"
import { callApi } from "../rpc-call"
import { centsOf } from "../settings/draft"
import { cap } from "./words"

export const CAP = "costs-cap"
export const CAP_FIELD = "costs-cap-field"
export const CAP_CHANGED = "costs-cap-changed"
export const EDIT = "costs-cap-edit"
export const MONTH = "costs-month"
export const TRY_AGAIN = "costs-again"

type Cap = { capCents: number; version: number }

export type CapForm = {
  text: string
  error: string
  /** The amount can't be a cap. Else the error is about the save. */
  isWrong: boolean
  /** Said at once, the `nth` time: the focus is in the field already, and a
   *  screen reader says nothing when it stays. 0: the focus brings it. */
  aloud: number
  /** What was there when it was opened. */
  version: number
  /** Another device saved this one meanwhile. */
  theirs: Cap | null
}

export type CostsState = {
  /** What our server said last; null until it came. */
  view: SpendSummary | null
  /** Another month was picked, and what came of it: until it comes, `view` is
   *  still the one before. */
  picked: { month: string; is: "loading" | "shown" | "failed" } | null
  form: CapForm | null
  failed: boolean
  offline: boolean
  busy: boolean
  said: string
  focus: { field: string } | null
}

const START: CostsState = {
  view: null,
  picked: null,
  form: null,
  failed: false,
  offline: false,
  busy: false,
  said: "",
  focus: null,
}

export const isThisMonth = ({ month, months }: SpendSummary) =>
  month === months[0]

const words = (no: Refused) =>
  no.kind === "limited"
    ? tooManyTries(Math.ceil(no.seconds / 60))
    : "It wasn’t saved. Try again."

/** As the form has it: empty is off. */
const capText = ({ capCents }: SpendSummary) =>
  capCents === 0 ? "" : cap(capCents).slice(1)

/** Undefined, or what is wrong with it. */
function problem(cents: number): string | undefined {
  if (Number.isNaN(cents)) return "Enter an amount in dollars, like 60."
  if (cents > MAX_CAP_CENTS) return `Up to ${cap(MAX_CAP_CENTS)} a month.`
  return undefined
}

const NO_CONNECTION = "Saving needs a connection."

type Typed = { currentTarget: { value: string } }

export type CostsPage = ReturnType<typeof costsPage>

export function costsPage({
  api = callApi,
  report = errorReporter.report,
  focused = () => document.activeElement?.id,
}: {
  api?: typeof callApi
  focused?: () => string | undefined
  report?: typeof errorReporter.report
} = {}) {
  let state = START
  let host: PageHost | undefined
  /** The last time it was asked what to show: an older answer is late. */
  let loads = 0
  let complaints = 0
  const { subscribe, tell: changed } = listeners()
  const set = (next: Partial<CostsState>) => {
    state = { ...state, ...next }
    changed()
  }

  const read = (month?: string) =>
    api((ours) => ours.spend.summary(month ? { month } : {}))

  /** What is on its way isn't wanted any more. */
  function forget() {
    loads += 1
    set({ picked: null })
  }

  /** The month to ask for. None: the one of now, also after midnight. */
  function wanted(): string | undefined {
    const { view, picked } = state
    const month = picked?.is === "loading" ? picked.month : view?.month
    return month === view?.months[0] ? undefined : month
  }

  /** Whether it came. What is there already stays when it doesn't. */
  async function load(): Promise<boolean> {
    const mine = ++loads
    set({ failed: false })
    const got = await read(wanted())
    // Another one takes over.
    if (mine !== loads) return true
    if (got.kind === "signed-out") {
      leaveSignedOut(host)
      return true
    }
    if (got.kind === "done") {
      set({ view: got.value })
      if (state.picked?.is === "loading") settle("shown")
      // What was said about an earlier one is over.
      else set({ picked: null })
      return true
    }
    settle("failed")
    set({ failed: !state.view })
    // Nothing to look at. Without a connection that is no fault of ours.
    if (state.failed && !state.offline)
      void report(
        toReport(
          "boundary",
          new Error(`Costs didn't load (${got.kind})`),
          host?.location.pathname ?? "",
          { routeId: "/_app/more/costs" }
        )
      )
    return false
  }

  function settle(is: "shown" | "failed") {
    const { picked } = state
    if (picked?.is === "loading") set({ picked: { ...picked, is } })
  }

  /** Not in the middle of a save: its own answer is the newer one. */
  const look = async () => state.busy || load()

  /** After a load that failed. Its button goes, so the focus has to. */
  async function tryAgain() {
    await load()
    set({ focus: { field: state.failed ? TRY_AGAIN : CAP } })
  }

  function pick(month: string) {
    if (!state.view || state.busy) return
    set({ picked: { month, is: "loading" }, form: null, said: "", focus: null })
    void load()
  }

  const isStopped = () => state.busy || state.offline || !state.view

  function edit() {
    const { view } = state
    if (!view || isStopped()) return
    const { version } = view
    const text = capText(view)
    forget()
    set({
      form: {
        text,
        error: "",
        isWrong: false,
        aloud: 0,
        version,
        theirs: null,
      },
      said: "",
      focus: { field: CAP_FIELD },
    })
  }

  /** Whether something is typed that isn't the cap already. */
  const hasTyped = () =>
    state.form !== null &&
    state.view !== null &&
    state.form.text !== capText(state.view)

  function type(text: string) {
    const { form } = state
    if (!form || state.busy) return
    // No message before the first Save, then as you type.
    const error = form.error && (problem(centsOf(text)) ?? "")
    set({ form: { ...form, text, error, isWrong: error !== "", aloud: 0 } })
  }

  /** Closes the form; what had the focus is gone with it. */
  const close = (said: string) =>
    set({ busy: false, form: null, said, focus: { field: EDIT } })

  function cancel() {
    if (!state.busy) close("")
  }

  function put({ capCents, version }: Cap) {
    forget()
    if (state.view) set({ view: { ...state.view, capCents, version } })
  }

  function saved(now: Cap) {
    put(now)
    const { capCents } = now
    close(
      capCents === 0
        ? "Cap saved: $0. AI is off."
        : `Cap saved: ${cap(capCents)} a month.`
    )
  }

  /** At the field, whether the focus was there (Enter) or not. */
  function complain(form: CapForm, error: string, isWrong = false) {
    complaints += 1
    const aloud = focused() === CAP_FIELD ? complaints : 0
    set({
      busy: false,
      form: { ...form, error, isWrong, aloud },
      focus: { field: CAP_FIELD },
    })
  }

  function refused(form: CapForm, no: Refused) {
    if (no.kind === "signed-out") leaveSignedOut(host)
    const error =
      no.kind === "conflict"
        ? "The cap changed on another device, and that didn’t load. Try again."
        : words(no)
    complain(form, error)
    // It may have been saved, and only the answer got lost.
    if (no.kind === "failed") void load()
  }

  /** Another device was faster: what it saved is asked for. */
  async function compare(form: CapForm, capCents: number) {
    const got = await read()
    if (got.kind === "signed-out") return refused(form, got)
    if (got.kind !== "done") return refused(form, { kind: "conflict" })
    const theirs = { capCents: got.value.capCents, version: got.value.version }
    // The same: its answer was lost on the way, and that other device was
    // this one.
    if (theirs.capCents === capCents) return saved(theirs)
    put(theirs)
    set({
      busy: false,
      form: { ...form, error: "", isWrong: false, theirs },
      focus: { field: CAP_CHANGED },
    })
  }

  /** On top of theirs, once you have seen it. */
  async function save() {
    const { form } = state
    if (!form || isStopped()) return
    const capCents = centsOf(form.text)
    const error = problem(capCents)
    if (error) return complain(form, error, true)
    // An answer that is on its way would come too late.
    forget()
    set({
      busy: true,
      said: "",
      focus: null,
      form: { ...form, error: "", isWrong: false },
    })
    const expectedVersion = form.theirs?.version ?? form.version
    const got = await api((ours) =>
      ours.spend.setCap({ capCents, expectedVersion })
    )
    if (got.kind === "done")
      return saved({ capCents, version: got.value.version })
    if (got.kind === "conflict") return compare(form, capCents)
    return refused(form, got)
  }

  function useTheirs() {
    const theirs = state.form?.theirs
    if (!theirs || state.busy) return
    close(`The cap is ${cap(theirs.capCents)}, as on your other device.`)
  }

  return {
    state: () => state,
    subscribe,
    hasTyped,
    watch(on: PageHost) {
      host = on
      const stop = watchPage(on, {
        offline: (offline) => {
          const { form } = state
          set({ offline })
          if (!offline && form?.error === NO_CONNECTION)
            set({ form: { ...form, error: "" } })
        },
        look,
      })
      return () => {
        stop()
        loads += 1
        host = undefined
      }
    },
    on: {
      tryAgain: () => void tryAgain(),
      pick: ({ currentTarget }: Typed) => pick(currentTarget.value),
      edit,
      type: ({ currentTarget }: Typed) => type(currentTarget.value),
      cancel,
      useTheirs,
      submit: (event: { preventDefault(): void }) => {
        event.preventDefault()
        void save()
      },
      /** Without a connection Save is off, and Enter would do nothing. */
      key: ({ key }: { key: string }) => {
        const { form, offline } = state
        if (key === "Enter" && form && offline && !state.busy)
          complain(form, NO_CONNECTION)
      },
    },
  }
}
