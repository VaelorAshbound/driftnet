// What the cards of Sign-in and devices share (DN-19): what they show, one
// thing at a time, and "Confirm it's you" for what a thief would do. Each
// card's own part: devices.ts and its neighbours. Passkeys have a flow of
// their own (passkeys-flow.ts).
import { signInFor } from "#/lib/sign-in-page"
import type { Account, SignedInDevice } from "../../contract"
import type { Refused } from "../auth-call"
import { onNewCookie } from "../cookie-turn"
import { deviceMemory } from "../device-memory"
import { devicePasskeys } from "../device-passkeys"
import { callApi, type Got } from "../rpc-call"
import { words, type Said } from "./passkeys-flow"

export type CardName = "devices" | "password" | "codes" | "email"

export type AccountState = {
  /** Null until they are here. */
  account: Account | null
  devices: SignedInDevice[] | null
  /** When they came, for "today" and "yesterday". */
  at: number
  /** They didn't come. */
  failed: boolean
  offline: boolean
  /** On its way to our server: nothing else can start. A button's name. */
  busy: string | null
  /** The device is asked whether it's you; `answered`: it said yes. */
  confirming: { answered: boolean } | null
  /** What came of it, in the card it was asked in. */
  said: (Said & { card: CardName }) | null
  /** Devices that turned out to be signed out already. */
  gone: string[]
  /** The card whose form is open. */
  form: CardName | null
  /** What is wrong with its fields, by their ids. */
  problems: Problems | null
  /** New backup codes, until you say that you have them. */
  codes: string[] | null
  /** Where the focus goes: a new object each time it has to go there. */
  focus: { field: string } | null
}

type Problems = {
  texts: Record<string, string>
  /** A new one each time, or a screen reader keeps quiet. */
  nth: number
  /** The focus was in this field already: said aloud then. */
  aloud: string | undefined
}

const START: AccountState = {
  account: null,
  devices: null,
  at: 0,
  failed: false,
  offline: false,
  busy: null,
  confirming: null,
  said: null,
  gone: [],
  form: null,
  problems: null,
  codes: null,
  focus: null,
}

/** How a form that did its work leaves. */
export const CLOSED = { form: null, problems: null } as const

/** The parts of `window` it uses (fakes in the tests). */
type Host = Pick<EventTarget, "addEventListener" | "removeEventListener"> & {
  navigator: { onLine: boolean }
  location: Pick<Location, "pathname" | "search" | "replace">
  document: Pick<
    Document,
    "addEventListener" | "removeEventListener" | "visibilityState"
  > & { activeElement?: { id: string } | null }
}

export type AccountPage = ReturnType<typeof accountPage>

export function accountPage({
  api = callApi,
  passkeys = devicePasskeys,
  memory = deviceMemory,
}: {
  api?: typeof callApi
  passkeys?: Pick<typeof devicePasskeys, "signIn">
  memory?: Pick<typeof deviceMemory, "hasPasskey" | "passkeyGone">
} = {}) {
  let state = START
  let host: Host | undefined
  /** The last time it was asked what to show: an older answer is late. */
  let loads = 0
  /** What to show was asked for, and hasn't come. */
  let waiting = false
  let asking = new AbortController()
  const listeners = new Set<() => void>()
  const set = (next: Partial<AccountState>) => {
    state = { ...state, ...next }
    for (const listener of listeners) listener()
  }

  const leaveFor = (address: string) => {
    // What still comes would send you somewhere else.
    loads += 1
    host?.location.replace(address)
  }
  /** Nobody is signed in any more: the same way out as session-watch.ts. */
  function leave() {
    const { pathname = "/", search = "" } = host?.location ?? {}
    leaveFor(signInFor(`${pathname}${search}`, "signed-out"))
  }

  async function load() {
    const mine = ++loads
    waiting = true
    set({ failed: false })
    const [account, devices] = await Promise.all([
      api((ours) => ours.account.get()),
      api((ours) => ours.session.list()),
    ])
    if (mine !== loads) return
    waiting = false
    if (account.kind === "done" && devices.kind === "done")
      return set({
        account: account.value,
        devices: devices.value,
        at: Date.now(),
        gone: [],
      })
    if ([account.kind, devices.kind].includes("signed-out")) return leave()
    // What is there already stays.
    set({ failed: state.account === null })
  }

  const stopped = () =>
    state.busy !== null || state.offline || state.confirming !== null

  /** What to change when fields are wrong: said there, and the focus goes to
   *  the first. Nothing when none is. */
  function wrong(
    texts: Record<string, string | undefined>
  ): Partial<AccountState> | undefined {
    const said = Object.entries(texts).flatMap(([field, text]) =>
      text ? [[field, text] as const] : []
    )
    const [first] = said
    if (!first) return undefined
    const [field] = first
    const was = host?.document.activeElement?.id
    return {
      said: null,
      problems: {
        texts: Object.fromEntries(said),
        nth: (state.problems?.nth ?? 0) + 1,
        aloud: was === field ? field : undefined,
      },
      focus: { field },
    }
  }

  /** One form at a time. */
  function openForm(card: CardName, field: string) {
    if (stopped()) return
    set({ form: card, problems: null, said: null, focus: { field } })
  }

  /** `button`: the one that opened it is back. */
  function closeForm(button: string) {
    if (stopped() && !state.offline) return
    set({ ...CLOSED, said: null, focus: { field: button } })
  }

  /** Shows that it's you, with a passkey: a new sign-in. Without one on this
   *  device only the sign-in page can. */
  async function confirmed(): Promise<Refused | { kind: "done" }> {
    if (!memory.hasPasskey()) return { kind: "not-fresh" }
    asking = new AbortController()
    const { signal } = asking
    set({ confirming: { answered: false } })
    // Its challenge may still be on the way, and Cancel doesn't wait for it.
    const cancelled = new Promise<{ kind: "cancelled" }>((resolve) =>
      signal.addEventListener("abort", () => resolve({ kind: "cancelled" }))
    )
    const answer = await Promise.race([
      cancelled,
      passkeys.signIn({
        signal,
        onAnswered: () => set({ confirming: { answered: true } }),
      }),
    ])
    if (answer.kind === "unknown-passkey") memory.passkeyGone()
    if (answer.kind === "done" || answer.kind === "limited") return answer
    return { kind: "not-fresh" }
  }

  /** One thing at a time. `button`: the one that shows that it is at it.
   *  `done` and `refused`: what changes then, all at once, so that a dialog
   *  that closes doesn't take the focus elsewhere. A no that `refused` has no
   *  words for is said here. The answer is there only for a yes. */
  async function act<T>(
    card: CardName,
    button: string,
    work: () => Promise<Got<T> | Refused>,
    {
      done = () => ({}),
      refused = () => undefined,
    }: {
      done?: (value: T) => Partial<AccountState>
      refused?: (no: Refused) => Partial<AccountState> | undefined
    } = {}
  ): Promise<Got<T> | undefined> {
    if (stopped()) return undefined
    // A list that was asked for before this would come too late: it is asked
    // for again at the end.
    loads += 1
    set({ busy: button, said: null, problems: null, focus: null })
    let renewed = false
    let answer = await work()
    if (answer.kind === "not-fresh") {
      const shown = await confirmed()
      answer = shown.kind === "done" ? await work() : shown
      renewed = shown.kind === "done"
    }
    const idle = { busy: null, confirming: null }
    if (answer.kind === "done") {
      set({ ...idle, ...done(answer.value) })
      if (renewed || waiting) void load()
      return answer
    }
    if (answer.kind === "signed-out") {
      set(idle)
      leave()
      return undefined
    }
    set({ ...idle, said: { card, ...words(answer) }, ...refused(answer) })
    // This device has a new sign-in: the list doesn't know it.
    if (renewed || waiting) void load()
    return undefined
  }

  /** Nothing to cancel once the device has answered. */
  function cancel() {
    if (state.confirming && !state.confirming.answered) asking.abort()
  }

  /** The connection, what to show as soon as there is one, and again when
   *  you come back: a link in a mail may have changed it. */
  function watch(on: Host) {
    host = on
    const look = () => {
      if (on.document.visibilityState === "visible" && !stopped()) void load()
    }
    const connection = () => {
      const offline = !on.navigator.onLine
      set({ offline })
      look()
    }
    connection()
    on.addEventListener("online", connection)
    on.addEventListener("offline", connection)
    on.document.addEventListener("visibilitychange", look)
    // The passkeys' card may have confirmed: this device is a new one then.
    const stop = onNewCookie(look)
    return () => {
      stop()
      asking.abort()
      on.removeEventListener("online", connection)
      on.removeEventListener("offline", connection)
      on.document.removeEventListener("visibilitychange", look)
    }
  }

  return {
    state: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    set,
    load,
    act,
    wrong,
    openForm,
    closeForm,
    api,
    cancel,
    /** Where the focus goes when the dialog closes: where the last step
     *  wants it, or back (true). */
    afterDialog: () =>
      (state.focus && document.getElementById(state.focus.field)) ?? true,
    leaveFor,
    watch,
  }
}
