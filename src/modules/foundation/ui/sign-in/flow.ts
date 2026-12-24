// The sign-in screen without its looks (DN-17, DN-18): one state for all its
// steps, what a press does, and what each answer changes. sign-in.tsx draws
// it.
import type { ComponentType } from "react"
import { inTime } from "#/lib/in-time"
import { siteKeyFor } from "#/lib/turnstile"
import { deviceMemory, type LastSignIn } from "../device-memory"
import { devicePasskeys } from "../device-passkeys"
import { formOf, sendForm } from "../form"
import { errorReporter, toReport } from "../error-reporting"
import type { PasskeyAnswer } from "../passkey"
import { ask, type Answer, type Step, type Tried } from "./ask"
import { humanCheck, type HumanCheck, type Turnstile } from "./human-check"
import {
  emailProblem,
  minutesUntil,
  NOT_AN_EMAIL,
  noteFor,
  type Trouble,
} from "./notes"
import { loadTurnstile } from "./turnstile-script"

/** The fields' ids. */
export type FieldName = "email" | "password" | "code"
/** Where the focus can go: a field, the passkey's button or the title. */
type FocusId = FieldName | "passkey" | "sign-in-title"
/** Waiting for the device to sign you in; once you are in, the offer of a
 *  passkey, and waiting for the device to make it. */
type Screen = Step | "sent" | "device" | "offer" | "adding"
/** What is wrong with a field, or with email and password together. */
type Problems = { [name in FieldName | "both"]?: string }

export type SignInState = {
  step: Screen
  /** The one sent, for when you come back to the password. */
  email: string
  busy: boolean
  problems: Problems | null
  trouble: Trouble | null
  minutes: number
  asking: boolean
  offline: boolean
  /** How somebody last signed in on this device: known in the browser only. */
  last: LastSignIn | null
  /** What came of the passkey: said under its button, not at the form's. */
  passkeyTrouble: Trouble | null
  /** Whether the email field's list offers a passkey. */
  autofill: boolean
  /** What draws the steps after the first, once it is here. */
  Later: ComponentType<LaterStepProps> | null
  /** Where the focus goes: a new object each time it has to go there. */
  focus: { field: FocusId } | null
  /** The field whose problem has to speak up by itself: it had the focus
   *  already, and a screen reader says nothing when that stays. `nth`: the
   *  same words may come again. */
  aloud: { field: FieldName; nth: number } | null
}

const START: SignInState = {
  step: "password",
  email: "",
  busy: false,
  problems: null,
  trouble: null,
  minutes: 0,
  asking: false,
  offline: false,
  last: null,
  Later: null,
  passkeyTrouble: null,
  autofill: false,
  focus: null,
  aloud: null,
}

const CODE_WORDS = {
  code: {
    missing: "Enter the 6 digits from your authenticator app.",
    wrong: "That code didn’t work. Codes change every 30 seconds.",
  },
  backup: {
    missing: "Enter a backup code.",
    wrong: "That code didn’t work. Each one works only once.",
  },
}

/** A passkey's challenge lasts five minutes: the list's gets a new one when
 *  you come back after nearly that. */
const AUTOFILL_FRESH = 4 * 60_000

/** You are in already: nobody waits longer than this for an offer. */
const OFFER_WITHIN = 3000

/** The next step's code: said when it takes longer than the first, given up
 *  after the second. */
const LOADING_AFTER = 500
const LOADED_WITHIN = 20_000

/** The parts of `window` it watches (fakes in the tests). */
type Host = Pick<Window, "addEventListener" | "removeEventListener"> & {
  navigator: { onLine: boolean }
  location?: { hash: string }
}

const text = (typed: FormData, name: FieldName) => {
  const value = typed.get(name)
  return typeof value === "string" ? value : ""
}

/** A backup code as it was made, `abcde-12345`, however it was typed. */
const backupCode = (typed: string) =>
  typed.replace(/[\s\p{Pd}]/gu, "").replace(/^.{5}(?=.)/, "$&-")

export type SignInFlow = ReturnType<typeof signInFlow>
export type LaterStepProps = { state: SignInState } & Pick<
  SignInFlow,
  "onSubmit" | "humanCheckIn" | "go"
>

export function signInFlow({
  onDone,
  trouble: before = null,
  focused = () => undefined,
  load = () => loadTurnstile(window),
  passkeys = devicePasskeys,
  memory = deviceMemory,
  loadLater = async () => ({ LaterStep: null }),
}: {
  onDone: () => void
  /** The id of what has the focus. */
  focused?: () => string | undefined
  /** What brought you here. Gone with the first try. */
  trouble?: Trouble | null
  load?: () => Promise<Turnstile>
  passkeys?: Omit<typeof devicePasskeys, "forget">
  memory?: Omit<typeof deviceMemory, "hasPasskey">
  /** The code of the steps after the first (sign-in.tsx has it). */
  loadLater?: () => Promise<{ LaterStep: SignInState["Later"] }>
}) {
  let state: SignInState = { ...START, trouble: before }
  let check: HumanCheck | undefined
  /** The last one sent. The step gets it only when it opens: its field
   *  keeps what is typed itself. */
  let email = ""
  /** When the server takes tries again. */
  let until = 0
  /** Counts the tries and the steps: an answer to an older one is late. */
  let current = 0
  let complaints = 0
  /** What the device was last asked, and when it was for the list. */
  let asking = new AbortController()
  let listedAt = 0
  const listeners = new Set<() => void>()

  const set = (change: Partial<SignInState>) => {
    state = { ...state, ...change }
    for (const listener of listeners) listener()
  }
  const complain = (problems: Problems) => {
    const field: FieldName = problems.code
      ? "code"
      : problems.email
        ? "email"
        : "password"
    complaints += 1
    const aloud = focused() === field ? { field, nth: complaints } : null
    set({ busy: false, trouble: null, problems, focus: { field }, aloud })
  }
  const startOf = (step: Screen): FocusId => {
    if (step === "code" || step === "backup") return "code"
    if (step === "forgot") return "email"
    if (step !== "password") return "sign-in-title"
    return email ? "password" : "email"
  }
  const go = (
    step: Screen,
    trouble: Trouble | null = null,
    field = startOf(step)
  ) => {
    current += 1
    until = 0
    const { offline, last, autofill, Later } = state
    const kept = { email, offline, last, autofill, Later }
    set({ ...START, ...kept, step, trouble, focus: { field } })
  }
  const wait = (seconds: number) => {
    until = Date.now() + seconds * 1000
    set({ busy: false, minutes: minutesUntil(until, Date.now()) })
  }

  async function goLater(step: Step | "sent") {
    const mine = current
    // While a try is on its way, the button says so already.
    const slow = setTimeout(() => {
      if (mine === current && !state.busy) set({ trouble: "loading" })
    }, LOADING_AFTER)
    const came = await inTime(loadLater(), LOADED_WITHIN).catch(() => null)
    clearTimeout(slow)
    if (mine !== current) return undefined
    if (!came) return set({ busy: false, trouble: "not-loaded" })
    set({ Later: came.LaterStep })
    return go(step)
  }

  function settle(answer: Exclude<Answer, { kind: "done" }>, wrong: Problems) {
    switch (answer.kind) {
      case "code":
      case "sent":
        return goLater(answer.kind)
      case "expired":
      case "used-up":
        return go("password", answer.kind)
      case "wrong":
        return complain(wrong)
      case "limited":
        return wait(answer.seconds)
      case "not-human":
        return set({ busy: false, trouble: answer.kind })
      default:
        return set({ busy: false, trouble: "failed" })
    }
  }

  /** You are in. A device that could have a passkey and has none is offered
   *  one first. */
  async function signedIn(how: LastSignIn) {
    memory.signedIn(how)
    if (
      how === "password" &&
      memory.mayOffer() &&
      (await inTime(passkeys.checksFingers(), OFFER_WITHIN).catch(() => false))
    )
      return go("offer")
    return onDone()
  }

  /** One at a time. `wrong` is what to say when it was. */
  async function attempt(work: () => Promise<Answer>, wrong: Problems = {}) {
    current += 1
    const mine = current
    set({ busy: true, problems: null, trouble: null, passkeyTrouble: null })
    const answer = await work()
    // You are in, also if you went back meanwhile. Busy until the page has
    // gone.
    if (answer.kind === "done") return signedIn("password")
    if (mine !== current) return
    await settle(answer, wrong)
  }

  /** With Turnstile's word for it that a person asks. */
  async function askAsPerson<S extends "password" | "forgot">(
    step: S,
    tried: Tried[S]
  ): Promise<Answer> {
    // On its way meanwhile: what comes of that is goLater's.
    void loadLater().catch(() => undefined)
    const token = await check?.take()
    if (!token) return { kind: "not-human" }
    const answer = await ask(step, tried, token)
    // That one is used up. One that hasn't come yet is left to come.
    if (!["done", "code", "sent"].includes(answer.kind)) check?.renew()
    return answer
  }

  async function sendPassword(typed: FormData) {
    email = text(typed, "email").trim()
    const password = text(typed, "password")
    const wrongEmail = emailProblem(email)
    if (wrongEmail || !password)
      return complain({
        ...(wrongEmail && { email: wrongEmail }),
        ...(!password && { password: "Enter your password." }),
      })
    return attempt(() => askAsPerson("password", { email, password }), {
      both: "Email or password is wrong.",
    })
  }

  async function sendForgot(typed: FormData) {
    email = text(typed, "email").trim()
    const wrongEmail = emailProblem(email)
    if (wrongEmail) return complain({ email: wrongEmail })
    return attempt(() => askAsPerson("forgot", { email }), {
      email: NOT_AN_EMAIL,
    })
  }

  /** Its step comes with the press, with the email that is typed already. */
  async function forgot(typed?: FormData) {
    if (state.busy) return
    if (typed) email = text(typed, "email").trim()
    await goLater("forgot")
  }

  async function sendCode(step: "code" | "backup", typed: FormData) {
    const code = text(typed, "code").trim()
    const { missing, wrong } = CODE_WORDS[step]
    if (step === "code" ? !/^\d{6}$/.test(code) : !code)
      return complain({ code: missing })
    const trustDevice = typed.has("trustDevice")
    return attempt(
      () =>
        step === "code"
          ? ask("code", { code, trustDevice })
          : ask("backup", { code: backupCode(code) }),
      { code: wrong }
    )
  }

  /** The step's form, sent: nothing while something stands in the way. */
  async function send(typed: FormData) {
    if (state.busy || noteFor(state)?.off) return
    const { step } = state
    if (step === "password") await sendPassword(typed)
    else if (step === "forgot") await sendForgot(typed)
    else if (step === "code" || step === "backup") await sendCode(step, typed)
  }

  /** The device is asked one thing at a time: the last one counts. */
  function askDevice() {
    asking.abort()
    asking = new AbortController()
    return {
      signal: asking.signal,
      onAnswered: () => set({ busy: true, problems: null, trouble: null }),
    }
  }

  /** Back at the start, and why; the passkey's button is where you were. */
  function noPasskey(answer: Exclude<PasskeyAnswer, { kind: "done" }>) {
    // Without one the password is the way in: its field gets the focus.
    const { kind } = answer
    if (kind === "no-passkeys" || kind === "unknown-passkey") {
      go("password")
      set({ passkeyTrouble: kind })
    } else {
      go("password", null, "passkey")
      if (kind === "limited") wait(answer.seconds)
      else if (kind === "cancelled" || kind === "expired")
        set({ passkeyTrouble: kind })
      else set({ passkeyTrouble: "failed" })
    }
    if (kind === "unknown-passkey") memory.passkeyGone()
    void offerInList()
  }

  async function askPasskey() {
    if (state.busy || state.offline || state.minutes > 0) return
    const ask = askDevice()
    go("device")
    const answer = await passkeys.signIn(ask)
    if (answer.kind === "done") return signedIn("passkey")
    if (ask.signal.aborted) return
    noPasskey(answer)
  }

  /** The email field's own list offers the passkey too, but only on a device
   *  where somebody signed in before: a stranger's visit asks our server
   *  nothing. */
  async function offerInList() {
    const { step, last, offline, minutes } = state
    if (step !== "password" || !last || offline || minutes > 0) return
    if (!(await passkeys.canAutofill().catch(() => false))) return
    // Something else was asked meanwhile.
    if (state.step !== "password" || state.busy) return
    listedAt = Date.now()
    set({ autofill: true })
    const { signal, onAnswered } = askDevice()
    let chosen = false
    const answer = await passkeys.signIn(
      {
        signal,
        onAnswered() {
          chosen = true
          onAnswered()
        },
      },
      { autofill: true }
    )
    if (answer.kind === "done") return signedIn("passkey")
    // Before you chose one, that it ended is no news.
    if (chosen) noPasskey(answer)
    else if (!signal.aborted) listedAt = 0
  }

  async function addPasskey() {
    if (state.busy || state.offline) return
    const ask = askDevice()
    go("adding")
    const answer = await passkeys.add(ask)
    if (answer.kind === "done" || answer.kind === "here-already") {
      memory.passkeyAdded()
      return onDone()
    }
    if (ask.signal.aborted) return
    go("offer", answer.kind === "cancelled" ? "not-added" : "failed")
  }

  function notNow() {
    memory.offerDeclined()
    onDone()
  }

  /** Nothing to cancel once the device has answered. */
  function cancel() {
    if (state.busy) return
    asking.abort()
    if (state.step === "device") noPasskey({ kind: "cancelled" })
    else if (state.step === "adding") go("offer", "not-added")
  }

  /** The ref of the place where Turnstile may show its box. */
  function humanCheckIn(box: HTMLElement | null) {
    if (!box) return
    const { documentElement, location } = box.ownerDocument
    const mine = humanCheck({
      box,
      dark: documentElement.classList.contains("dark"),
      siteKey: siteKeyFor(location.hostname),
      load,
      onAsking: (asking) => set({ asking }),
      onFailed: (why) =>
        void errorReporter.report(
          toReport("error", new Error(`Turnstile: ${why}`), "/sign-in")
        ),
    })
    check = mine
    return () => {
      check = undefined
      mine.stop()
    }
  }

  /** The connection, and the minutes left, by the clock: a phone that slept
   *  meanwhile is right again a second after it wakes. */
  function watch(host: Host) {
    const renewList = () => {
      if (Date.now() - listedAt > AUTOFILL_FRESH) void offerInList()
    }
    const connection = () => {
      set({ offline: !host.navigator.onLine })
      renewList()
    }
    const onKey = ({ key }: { key: string }) => {
      if (key === "Escape") cancel()
    }
    let back: ReturnType<typeof setTimeout> | undefined
    const onFocus = () => {
      // Not at once: the prompt of a passkey you chose gives the focus back
      // too, just before its answer.
      clearTimeout(back)
      back = setTimeout(renewList, 500)
    }
    set({ last: memory.last() })
    if (host.location?.hash === "#forgot") void forgot()
    connection()
    host.addEventListener("keydown", onKey)
    host.addEventListener("focus", onFocus)
    host.addEventListener("online", connection)
    host.addEventListener("offline", connection)
    const timer = setInterval(() => {
      const minutes = minutesUntil(until, Date.now())
      if (minutes === state.minutes) return
      set(minutes > 0 ? { minutes } : { minutes, trouble: "waited" })
    }, 1000)
    return () => {
      clearInterval(timer)
      clearTimeout(back)
      asking.abort()
      host.removeEventListener("keydown", onKey)
      host.removeEventListener("focus", onFocus)
      host.removeEventListener("online", connection)
      host.removeEventListener("offline", connection)
    }
  }

  function subscribe(listener: () => void) {
    listeners.add(listener)
    return () => void listeners.delete(listener)
  }

  return {
    state: () => state,
    subscribe,
    go: (step: Step) => go(step),
    send,
    onSubmit: sendForm(send),
    forgot,
    onForgot: ({ currentTarget }: { currentTarget: EventTarget }) =>
      forgot(formOf(currentTarget)),
    askPasskey,
    addPasskey,
    notNow,
    cancel,
    humanCheckIn,
    watch,
  }
}
