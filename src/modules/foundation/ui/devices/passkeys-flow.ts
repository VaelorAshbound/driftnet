// The owner's passkeys without their looks (DN-18): the list, and what
// adding, renaming and removing one does. passkeys-card.tsx draws it.
import { inTime } from "#/lib/in-time"
import type { PasskeyRow } from "../../auth/passkey"
import { callAuth, tooManyTries, type Refused, type Send } from "../auth-call"
import { withCookie } from "../cookie-turn"
import { deviceMemory } from "../device-memory"
import { devicePasskeys } from "../device-passkeys"
import { sendForm } from "../form"
import { listeners } from "../listeners"
import { leaveSignedOut, type PageHost, watchPage } from "../page-watch"
import type { PasskeyAnswer } from "../passkey"

export const NAME = "passkey-name"
export const TITLE = "passkeys-title"
export const DIALOG = "passkeys-dialog-title"
export const OFFLINE = "Changes here need a connection."
/** Its id, once on a screen: what is off for it is described by it. */
export const OFFLINE_WHY = "offline-why"
export const renameButton = (id: string) => `rename-${id}`

/** Milliseconds. It is gone either way: nobody waits for long. */
const DEVICE_WITHIN = 2000

export type Said = { text: string; again?: boolean }

export type PasskeysState = {
  /** Null until they are here. */
  passkeys: PasskeyRow[] | null
  /** They didn't come. */
  failed: boolean
  offline: boolean
  /** On its way to our server: nothing else can start. */
  busy: boolean
  /** What the dialog is about; it keeps saying so while it closes. */
  dialog: "remove" | "confirm" | "add"
  open: boolean
  /** The one to remove. */
  target: PasskeyRow | null
  /** The one whose name is open. */
  renaming: string | null
  nameProblem: string | null
  /** What came of it. `again`: only a new sign-in helps. */
  said: Said | null
  /** Where the focus goes: a new object each time it has to go there. */
  focus: { field: string } | null
}

const START: PasskeysState = {
  passkeys: null,
  failed: false,
  offline: false,
  busy: false,
  dialog: "add",
  open: false,
  target: null,
  renaming: null,
  nameProblem: null,
  said: null,
  focus: null,
}

type Done = { kind: "done" }
type Outcome = PasskeyAnswer | { kind: "unconfirmed" }

export function words(outcome: Exclude<Outcome, Done>): Said {
  switch (outcome.kind) {
    case "cancelled":
      return { text: "Nothing changed." }
    case "here-already":
      return { text: "This device has a passkey for Driftnet already." }
    case "no-passkeys":
      return { text: "This browser can’t use passkeys." }
    case "not-fresh":
    case "unconfirmed":
      return {
        text: "Nothing changed. You signed in a while ago, so this needs a new sign-in first.",
        again: true,
      }
    case "limited":
      return { text: tooManyTries(Math.ceil(outcome.seconds / 60)) }
    default:
      return { text: "That didn’t go through. Try again." }
  }
}

/** The server takes ten questions about passkeys (auth/limits.ts), and starts
 *  counting again only after a minute without one. So a change made on
 *  another device in the last minute can be missed. */
const LOOK_AFTER_MS = 65_000

/** A row's button: its value is the passkey's id. */
type Pressed = { currentTarget: { value: string } }

export type PasskeysFlow = ReturnType<typeof passkeysFlow>

export function passkeysFlow({
  send,
  passkeys = devicePasskeys,
  memory = deviceMemory,
}: {
  send?: Send
  passkeys?: Pick<typeof devicePasskeys, "signIn" | "add" | "forget">
  memory?: Pick<typeof deviceMemory, "passkeyAdded" | "passkeyGone">
} = {}) {
  let state = START
  /** What was started last. One that was cancelled changes nothing more. */
  let current = 0
  let asking = new AbortController()
  let host: PageHost | undefined
  /** The last list that was asked for. One that comes after a change of
   *  yours is older than it. */
  let loads = 0
  let askedAt = 0
  const { subscribe, tell: changed } = listeners()
  const set = (next: Partial<PasskeysState>) => {
    state = { ...state, ...next }
    changed()
  }

  const change = async (
    path: string,
    body: object
  ): Promise<Done | Refused> => {
    const answer = await withCookie(() => callAuth(path, body, {}, send))
    return "refused" in answer ? answer.refused : { kind: "done" }
  }

  /** False when it didn't come. */
  async function ask(): Promise<boolean> {
    const mine = ++loads
    askedAt = Date.now()
    set({ failed: false })
    const path = "/passkey/list-user-passkeys"
    const answer = await withCookie(() => callAuth(path, undefined, {}, send))
    if (mine !== loads) return true
    if (!("refused" in answer)) {
      const rows = answer.body as PasskeyRow[]
      const { renaming } = state
      const isGone = renaming && !rows.some(({ id }) => id === renaming)
      set({
        passkeys: rows,
        ...(isGone && { renaming: null, focus: { field: TITLE } }),
      })
      return true
    }
    // It needn't wait a minute to be asked for again.
    askedAt = 0
    if (answer.refused.kind !== "signed-out") return false
    leaveSignedOut(host)
    return true
  }

  async function load() {
    if (!(await ask())) set({ failed: true, passkeys: null })
  }

  /** What is there already stays when it doesn't come, and nothing you are
   *  at is disturbed. */
  async function look(): Promise<boolean> {
    if (state.busy || state.open || state.renaming) return true
    if (state.passkeys && Date.now() - askedAt < LOOK_AFTER_MS) return true
    const came = await ask()
    if (!came) set({ failed: !state.passkeys })
    return came
  }

  /** It ended without what you asked for. */
  function ended(outcome: Exclude<Outcome, Done>) {
    // It may have to stay: new backup codes are on the same page.
    if (outcome.kind === "signed-out" && leaveSignedOut(host)) return
    set({ busy: false, open: false, said: words(outcome), focus: null })
  }

  /** The device is asked one thing at a time: the last one counts. */
  function askDevice(
    dialog: "confirm" | "add",
    answered = (_credentialId: string) => {}
  ) {
    asking.abort()
    asking = new AbortController()
    // The dialog may be open with other words: the focus starts over.
    const focus = state.open ? { field: DIALOG } : null
    set({ dialog, open: true, busy: false, said: null, focus })
    const onAnswered = (credentialId: string) => {
      answered(credentialId)
      set({ busy: true })
    }
    return { signal: asking.signal, onAnswered }
  }

  /** Does it; on a sign-in of a while ago once the owner has shown that it's
   *  them, with a passkey, which is a new sign-in. */
  async function sensitive(
    work: () => Promise<PasskeyAnswer>
  ): Promise<Outcome> {
    const first = await work()
    if (first.kind !== "not-fresh" || !state.passkeys?.length) return first
    const shown = await passkeys.signIn(askDevice("confirm"))
    if (shown.kind === "done") return work()
    return shown.kind === "limited" ? shown : { kind: "unconfirmed" }
  }

  const stopped = () => state.busy || state.offline || state.open

  async function add() {
    if (stopped()) return
    set({ renaming: null })
    const mine = ++current
    let made: string | undefined
    const ask = () => askDevice("add", (credentialId) => (made = credentialId))
    const outcome = await sensitive(() => passkeys.add(ask()))
    if (mine !== current) return
    const here = outcome.kind === "done" || outcome.kind === "here-already"
    if (!here) return ended(outcome)
    set({ busy: true })
    memory.passkeyAdded()
    // For one that was here already too: its answer may have been lost.
    await load()
    if (outcome.kind !== "done") return ended(outcome)
    // Not just any that is new: another device may have added one meanwhile.
    const added = state.passkeys?.find((one) => one.credentialId === made)
    set({
      busy: false,
      open: false,
      said: { text: "Passkey added. Give it a name you’ll recognise." },
      renaming: added?.id ?? null,
      nameProblem: null,
      focus: { field: added ? NAME : TITLE },
    })
  }

  function askToRemove(id: string) {
    const target = state.passkeys?.find((one) => one.id === id)
    if (stopped() || !target) return
    set({
      dialog: "remove",
      open: true,
      target,
      said: null,
      renaming: null,
      focus: null,
    })
  }

  /** Those that are left when this one is gone. */
  function without(id: string) {
    const left = (state.passkeys ?? []).filter((one) => one.id !== id)
    if (left.length === 0) memory.passkeyGone()
    return left
  }

  async function remove() {
    const { target } = state
    if (!target || state.busy || state.offline) return
    const { id, name, credentialId } = target
    const mine = ++current
    loads += 1
    const outcome = await sensitive(() => {
      set({ busy: true })
      return change("/passkey/delete-passkey", { id })
    })
    if (mine !== current) return
    // Not there any more: that is what was asked for.
    if (outcome.kind !== "done" && outcome.kind !== "unknown-passkey")
      return ended(outcome)
    const left = without(id)
    // Before it says so: whoever leaves then would keep it in the phone's list.
    await inTime(passkeys.forget(credentialId), DEVICE_WITHIN).catch(() => {})
    set({
      passkeys: left,
      busy: false,
      open: false,
      said: { text: `${name} removed.` },
      focus: { field: TITLE },
    })
  }

  function startRename(id: string) {
    if (stopped()) return
    set({ renaming: id, nameProblem: null, said: null, focus: { field: NAME } })
  }

  function stopRename() {
    const { renaming } = state
    if (!renaming || state.busy) return
    set({
      renaming: null,
      said: null,
      focus: { field: renameButton(renaming) },
    })
  }

  async function rename(typed: FormData) {
    const { renaming: id } = state
    if (!id || stopped()) return
    const field = typed.get("name")
    const name = typeof field === "string" ? field.trim() : ""
    if (!name)
      return set({ nameProblem: "Give it a name.", focus: { field: NAME } })
    loads += 1
    set({ busy: true, nameProblem: null, said: null })
    const outcome = await change("/passkey/update-passkey", { id, name })
    if (outcome.kind === "unknown-passkey")
      return set({
        busy: false,
        renaming: null,
        passkeys: without(id),
        said: { text: "That passkey is gone: another device removed it." },
        focus: { field: TITLE },
      })
    if (outcome.kind !== "done") return ended(outcome)
    set({
      busy: false,
      renaming: null,
      passkeys: (state.passkeys ?? []).map((one) =>
        one.id === id ? { ...one, name } : one
      ),
      said: { text: `Renamed to ${name}.` },
      focus: { field: renameButton(id) },
    })
  }

  /** Nothing to cancel once it is on its way to our server. */
  function cancel() {
    const { busy, open, dialog } = state
    if (busy || !open) return
    current += 1
    asking.abort()
    const said = words({
      kind: dialog === "confirm" ? "unconfirmed" : "cancelled",
    })
    set({ open: false, said: dialog === "remove" ? null : said, focus: null })
  }

  /** The connection, and the list: as soon as there is one, on Refresh, and
   *  when you come back. */
  function watch(on: PageHost) {
    host = on
    const stop = watchPage(on, {
      offline: (offline) => set({ offline }),
      look: async () => state.offline || look(),
    })
    return () => {
      stop()
      asking.abort()
    }
  }

  return {
    state: () => state,
    subscribe,
    load,
    add,
    askToRemove,
    onAskToRemove: (event: Pressed) => askToRemove(event.currentTarget.value),
    remove,
    startRename,
    onStartRename: (event: Pressed) => startRename(event.currentTarget.value),
    stopRename,
    rename,
    onRename: sendForm(rename),
    /** Escape in the name keeps the old one. */
    onNameKey: ({ key }: { key: string }) => {
      if (key === "Escape") stopRename()
    },
    cancel,
    /** Where the focus goes when the dialog closes: where the last step wants
     *  it, or back (true). */
    afterDialog: () =>
      (state.focus && document.getElementById(state.focus.field)) ?? true,
    watch,
  }
}
