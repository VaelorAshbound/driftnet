// The last answers of our server, to read without a connection (DN-26, ADR
// 0013). The service worker keeps them (src/sw-kept.ts); every call of a
// screen passes through here (rpc-call.ts).
import type { AnyContractProcedure } from "@orpc/contract"
import { inTime } from "#/lib/in-time"
import type { KeepFailure, KeptAnswer, KeptMessage } from "#/lib/kept"
import { SIGN_IN } from "#/lib/sign-in-page"
import type { foundationContract } from "../contract"
import { connection } from "./connection"
import { errorReporter } from "./error-reporting"

/**
 * What may be kept on the device: only what is read, and shown on a screen.
 * Never the legal name (legal.get), the account or where you are signed in
 * (account.get, session.list): too private for a cache, and an old list of
 * devices would be a false comfort. A new one has to be put here by hand.
 */
export const KEPT = new Set<NameIn<typeof foundationContract>>([
  "jobs/get",
  "jobs/list",
  "jobs/overview",
  "push/get",
  "settings/get",
  "spend/summary",
])

/** `lead/list`: the procedures of a contract, by their address. */
export type NameIn<C> = {
  [K in keyof C & string]: C[K] extends AnyContractProcedure
    ? K
    : `${K}/${NameIn<C[K]>}`
}[keyof C & string]

/** Whose screen asks, and which of its answers may be kept, by hand as above
 *  (ADR 0015). */
export type Module = { id: string; kept: ReadonlySet<string> }
const FOUNDATION: Module = { id: "foundation", kept: KEPT }

const OURS = "/api/rpc/"
const ANSWER_WITHIN = 3000
/** Nobody waits for it: all of the app's pages, one after the other, and a
 *  worker that is still being installed. */
const KEEP_WITHIN = 60_000
const CHANNEL = "driftnet-forget"
/** For leaving: nobody waits longer for a worker that isn't there. */
const FORGET_WITHIN = 1000

const GROUPS = new Set(Array.from(KEPT, (name) => name.split("/")[0]))
const groupOf = (name: string) => name.split("/")[0] ?? ""
/** The groups that a call which isn't a kept one may change something of. */
function changedBy(name: string): string[] {
  // Settings say whether there is one.
  if (name === "legal/update") return ["settings"]
  // The quiet hours are the schedule's.
  if (name === "settings/update") return ["settings", "push"]
  return GROUPS.has(groupOf(name)) ? [groupOf(name)] : []
}

type Port = Pick<Worker, "postMessage">
type Container = Pick<
  EventTarget,
  "addEventListener" | "removeEventListener"
> & {
  ready: Promise<{ active: Port | null }>
}

export function keptAnswers({
  container = globalThis.navigator?.serviceWorker as Container | undefined,
  shown = connection,
  report = errorReporter.report,
}: {
  container?: Container | undefined
  shown?: Pick<typeof connection, "loaded" | "answered">
  report?: typeof errorReporter.report
} = {}) {
  let begin: (entry: string) => void = () => {}
  /** The page's own file, once it says it (toasts.tsx). */
  const entry = new Promise<string>((resolve) => (begin = resolve))
  /** What this page got: also for a worker that takes over, which starts
   *  empty. */
  const got = new Map<string, KeptAnswer>()

  /** How often something of a group was changed here, and all forgotten: what
   *  was asked for before the last time may be older than what you see. */
  const changes = new Map<string, number>()
  let life = 0
  const markOf = (group: string) => `${life} ${changes.get(group) ?? 0}`

  function changed(groups: string[]) {
    for (const group of groups)
      changes.set(group, (changes.get(group) ?? 0) + 1)
    for (const key of got.keys())
      if (groups.includes(groupOf(key))) got.delete(key)
  }

  function forgetHere() {
    life += 1
    got.clear()
  }

  async function tell(
    message: KeptMessage,
    ports: MessagePort[] = [],
    isStill = () => true
  ) {
    const { active } = (await container?.ready) ?? {}
    if (isStill()) active?.postMessage(message, ports)
  }

  /** `isStill`: whether it may still be sent, once there is a worker. */
  async function ask<T>(
    message: KeptMessage,
    { within = ANSWER_WITHIN, isStill = (): boolean => true } = {}
  ): Promise<T> {
    const { port1, port2 } = new MessageChannel()
    const answer = new Promise<T>((resolve) => {
      port1.onmessage = ({ data }) => resolve(data as T)
    })
    try {
      // There may never be a worker: that wait has to end too.
      return await inTime(
        tell(message, [port2], isStill).then(() => answer),
        within
      )
    } finally {
      port1.close()
    }
  }

  /** What the worker couldn't keep is told: it has no way to our log. */
  async function complain(what: string, failure: Promise<KeepFailure>) {
    // Late, or replaced meanwhile: the next time.
    const name = await failure.catch(() => null)
    if (name)
      void report({
        kind: "serviceworker",
        message: `Service worker couldn't keep ${what}: ${name}`,
        route: globalThis.location?.pathname ?? "",
      })
  }

  async function keep(key: string) {
    const mark = markOf(groupOf(key))
    const answer = got.get(key)
    const own = await entry
    if (!answer) return
    const message = { type: "KEEP_ANSWER", entry: own, key, ...answer } as const
    const isStill = () => mark === markOf(groupOf(key))
    const told = ask<KeepFailure>(message, { within: KEEP_WITHIN, isStill })
    await complain("answers", told)
  }

  /** Nobody is signed in here any more: in no window. */
  async function forget(): Promise<void> {
    forgetHere()
    if (!container) return
    const windows = new BroadcastChannel(CHANNEL)
    windows.postMessage(null)
    windows.close()
    await ask({ type: "FORGET" }, { within: FORGET_WITHIN }).catch(() => null)
  }

  async function heard(response: Response): Promise<Response> {
    shown.answered()
    if (response.status === 401) await forget()
    return response
  }

  /** What this page or, unless something was changed since, the device has. */
  async function find(key: string): Promise<KeptAnswer | null> {
    const here = got.get(key)
    if (here || changes.has(groupOf(key))) return here ?? null
    const asked = entry.then((own) =>
      ask<KeptAnswer | null>({ type: "GIVE_ANSWER", entry: own, key })
    )
    return inTime(asked, ANSWER_WITHIN).catch(() => null)
  }

  /** From here on, what was known before doesn't count: neither while it is
   *  on its way, nor when its answer gets lost. */
  async function change(groups: string[], send: () => Promise<Response>) {
    changed(groups)
    try {
      const response = await send()
      for (const group of groups) void tell({ type: "DROP_ANSWERS", group })
      return await heard(response)
    } finally {
      changed(groups)
    }
  }

  /** Like fetch(), for a call to our own API: without a connection a screen
   *  gets what it got the last time. */
  async function load(
    request: Request,
    init?: RequestInit,
    { id, kept: mayKeep } = FOUNDATION
  ): Promise<Response> {
    const asked = new URL(request.url).pathname.slice(`${OURS}${id}/`.length)
    // Another module's are one group, with its name: any change of its own
    // ends them all.
    const name = id === FOUNDATION.id ? asked : `${id}/${asked}`
    const send = () => fetch(request, init)
    if (!container) return send()
    if (!mayKeep.has(asked)) {
      // Another module's: also from a screen that keeps nothing itself.
      const groups = id === FOUNDATION.id ? changedBy(asked) : [id]
      return groups.length ? change(groups, send) : heard(await send())
    }
    const key = `${name}?${await request.clone().text()}`
    const mark = markOf(groupOf(name))
    const isStill = () => mark === markOf(groupOf(name))
    try {
      const response = await heard(await send())
      if (!response.ok) return response
      const answer = { body: await response.text(), at: Date.now() }
      shown.loaded(name, answer.at, false)
      if (isStill()) {
        got.set(key, answer)
        void keep(key)
      }
      return new Response(answer.body, response)
    } catch (error) {
      const known = await find(key)
      if (!known || !isStill()) throw error
      shown.loaded(name, known.at, true)
      return new Response(known.body, {
        headers: { "content-type": "application/json" },
      })
    }
  }

  /** Keeps these pages, those that aren't yet. */
  async function keepPages(paths: readonly string[]) {
    if (!container) return
    const message = { type: "KEEP_PAGES", entry: await entry, paths } as const
    await complain("pages", ask<KeepFailure>(message, { within: KEEP_WITHIN }))
  }

  /**
   * From the moment the page works, as an effect. `pages`: those of the app.
   * On the sign-in page everything goes: whoever is there isn't signed in,
   * however they got there.
   */
  function start(own: string, pages: readonly string[], on: Window = window) {
    begin(own)
    if (on.location.pathname === SIGN_IN) {
      void forget()
      return () => {}
    }
    const again = () => {
      void keepPages(pages)
      for (const key of got.keys()) void keep(key)
    }
    // Without a connection a page can only come from the worker. Said when it
    // can be: our log has no other way to know.
    const { pathname } = on.location
    const cameBack = () =>
      void report({
        kind: "serviceworker",
        message: "Service worker opened a page offline",
        route: pathname,
      })
    if (!on.navigator.onLine)
      on.addEventListener("online", cameBack, { once: true })
    void keepPages(pages)
    container?.addEventListener("controllerchange", again)
    const windows = container && new BroadcastChannel(CHANNEL)
    windows?.addEventListener("message", forgetHere)
    return () => {
      windows?.close()
      on.removeEventListener("online", cameBack)
      container?.removeEventListener("controllerchange", again)
    }
  }

  return { load, start, keepPages, forget }
}

/** The app's own. */
export const kept = keptAnswers()
