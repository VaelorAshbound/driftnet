// One thing to send at a time, and what stands in its way (DN-19): for the
// pages and cards with a single form. The sign-in screen has more steps and
// a flow of its own (sign-in/flow.ts).
import type { Refused } from "./auth-call"
import { minutesUntil, type Trouble } from "./sign-in/notes"

type Host = Pick<EventTarget, "addEventListener" | "removeEventListener"> & {
  navigator: { onLine: boolean }
}

type Attempt = {
  /** What is being done, for the words (sign-in/notes.ts). */
  step: string
  busy: boolean
  offline: boolean
  /** Until the server takes tries again. */
  minutes: number
  trouble: Trouble | null
  /** Only signing in has a check that asks something. */
  asking: false
}

/** Said by `attempt` itself; any other no is its caller's to tell. */
const isTrouble = (kind: string) => kind === "failed" || kind === "not-loaded"

/** `own`: what else the page has to remember. */
export function attempts<Own extends object>(step: string, own: Own) {
  let state: Attempt & Own = {
    step,
    busy: false,
    offline: false,
    minutes: 0,
    trouble: null,
    asking: false,
    ...own,
  }
  /** When the server takes tries again. */
  let until = 0
  const listeners = new Set<() => void>()

  const set = (change: Partial<Attempt & Own>) => {
    state = { ...state, ...change }
    for (const listener of listeners) listener()
  }

  const change = (ours: Partial<Attempt>) => set(ours as Partial<Attempt & Own>)

  /** Sends it, unless something is in the way. Too many tries and a try that
   *  failed are said here; any other answer is the caller's. `leaves`: the
   *  page goes away once it is done, and stays busy until then. */
  async function attempt<A extends { kind: string }>(
    work: () => Promise<A | Refused>,
    { leaves = false } = {}
  ): Promise<A | Refused | undefined> {
    if (state.busy || state.offline || state.minutes > 0) return undefined
    change({ busy: true, trouble: null })
    const answer = await work()
    if ("seconds" in answer) until = Date.now() + answer.seconds * 1000
    change({
      busy: leaves && answer.kind === "done",
      trouble: isTrouble(answer.kind) ? answer.kind : null,
      minutes: minutesUntil(until, Date.now()),
    })
    return answer
  }

  /** The connection, and the minutes as they pass: by the clock, so a phone
   *  that slept meanwhile is right a second later. */
  function watch(host: Host) {
    const connection = () => change({ offline: !host.navigator.onLine })
    connection()
    host.addEventListener("online", connection)
    host.addEventListener("offline", connection)
    const timer = setInterval(() => {
      const minutes = minutesUntil(until, Date.now())
      if (minutes === state.minutes) return
      change(minutes > 0 ? { minutes } : { minutes, trouble: "waited" })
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

  return { state: () => state, set, attempt, watch, subscribe }
}
