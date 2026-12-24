// The sign-in screen without its looks (DN-17): one state for its three
// steps, what a press does, and what each answer changes. sign-in.tsx draws
// it.
import { siteKeyFor } from "#/lib/turnstile"
import { errorReporter, toReport } from "../error-reporting"
import { ask, type Answer, type Step } from "./ask"
import { humanCheck, type HumanCheck, type Turnstile } from "./human-check"
import { emailProblem, minutesUntil, noteFor, type Trouble } from "./notes"
import { loadTurnstile } from "./turnstile-script"

/** The fields' ids. */
export type FieldName = "email" | "password" | "code"
/** What is wrong with a field, or with email and password together. */
type Problems = { [name in FieldName | "both"]?: string }

export type SignInState = {
  step: Step
  /** The one sent, for when you come back to the password. */
  email: string
  busy: boolean
  problems: Problems | null
  trouble: Trouble | null
  minutes: number
  asking: boolean
  offline: boolean
  /** Where the focus goes: a new object each time it has to go there. */
  focus: { field: FieldName } | null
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

/** The parts of `window` it watches (fakes in the tests). */
type Host = Pick<Window, "addEventListener" | "removeEventListener"> & {
  navigator: { onLine: boolean }
}

const text = (typed: FormData, name: FieldName) => {
  const value = typed.get(name)
  return typeof value === "string" ? value : ""
}

/** A backup code as it was made, `abcde-12345`, however it was typed. */
const backupCode = (typed: string) =>
  typed.replace(/[\s\p{Pd}]/gu, "").replace(/^.{5}(?=.)/, "$&-")

export type SignInFlow = ReturnType<typeof signInFlow>

export function signInFlow({
  onDone,
  trouble: before = null,
  focused = () => undefined,
  load = () => loadTurnstile(window),
}: {
  onDone: () => void
  /** The id of what has the focus. */
  focused?: () => string | undefined
  /** What brought you here. Gone with the first try. */
  trouble?: Trouble | null
  load?: () => Promise<Turnstile>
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
  const go = (step: Step, trouble: Trouble | null = null) => {
    current += 1
    until = 0
    const { offline } = state
    const field = step !== "password" ? "code" : email ? "password" : "email"
    set({ ...START, email, offline, step, trouble, focus: { field } })
  }

  function settle(answer: Exclude<Answer, { kind: "done" }>, wrong: Problems) {
    switch (answer.kind) {
      case "code":
        return go("code")
      case "expired":
      case "used-up":
        return go("password", answer.kind)
      case "wrong":
        return complain(wrong)
      case "limited":
        until = Date.now() + answer.seconds * 1000
        return set({ busy: false, minutes: minutesUntil(until, Date.now()) })
      case "not-human":
      case "failed":
        return set({ busy: false, trouble: answer.kind })
    }
  }

  /** One at a time. `wrong` is what to say when it was. */
  async function attempt(work: () => Promise<Answer>, wrong: Problems) {
    current += 1
    const mine = current
    set({ busy: true, problems: null, trouble: null })
    const answer = await work()
    // You are in, also if you went back meanwhile. Busy until the page has
    // gone.
    if (answer.kind === "done") return onDone()
    if (mine !== current) return
    settle(answer, wrong)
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
    const tried = { email, password }
    return attempt(
      async () => {
        const token = await check?.take()
        if (!token) return { kind: "not-human" }
        const answer = await ask("password", tried, token)
        // That one is used up. One that hasn't come yet is left to come.
        if (answer.kind !== "done" && answer.kind !== "code") check?.renew()
        return answer
      },
      { both: "Email or password is wrong." }
    )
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
    if (state.step === "password") await sendPassword(typed)
    else await sendCode(state.step, typed)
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
    const connection = () => set({ offline: !host.navigator.onLine })
    connection()
    host.addEventListener("online", connection)
    host.addEventListener("offline", connection)
    const timer = setInterval(() => {
      const minutes = minutesUntil(until, Date.now())
      if (minutes === state.minutes) return
      set(minutes > 0 ? { minutes } : { minutes, trouble: "waited" })
    }, 1000)
    return () => {
      clearInterval(timer)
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
    humanCheckIn,
    watch,
  }
}

/** A form's `onSubmit`: ours to send, never the browser's. */
export const sendForm =
  (send: (typed: FormData) => Promise<void>) =>
  (event: { preventDefault(): void; currentTarget: HTMLFormElement }) => {
    event.preventDefault()
    void send(new FormData(event.currentTarget))
  }

type Selectable = { focus(): void; select?(): void }

/** What is in the field is selected: typing takes its place. */
export function focusField(
  focus: SignInState["focus"],
  page: { getElementById(id: string): Selectable | null }
) {
  const field = focus && page.getElementById(focus.field)
  field?.focus()
  field?.select?.()
}
