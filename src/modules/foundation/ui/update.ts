// DN-14 T6: "A new version is ready" (ADR 0002, "Updates"). A new service
// worker waits while the app is open, so an open screen never loses the
// files it still needs. This finds it, says so once, and changes over when
// you say so: the page never reloads by itself.
import { toast } from "#/components/ui/toast"
import { inTime, TooLate } from "#/lib/in-time"
import { connection } from "./connection"
import { pageGoes } from "./leaving"
import { carriesWords, lookAgain } from "./page-watch"

type Worker = EventTarget & {
  state: string
  postMessage(message: unknown, transfer?: Transferable[]): void
}
type Registration = EventTarget & {
  active: Worker | null
  waiting: Worker | null
  installing: Worker | null
  update(): Promise<unknown>
}
type Page = EventTarget & { visibilityState: string }
type Offer = (update: () => Promise<void>) => void
/** Resolves to the version newer than the page's: offered, or on its way. */
type Look = () => Promise<Worker | null>
export type Router = {
  invalidate(options: { sync: boolean }): Promise<unknown>
  state: { matches: { status: string }[] }
}
type Tapped = {
  location: { reload(): void }
  document: {
    activeElement: {
      closest<E extends Pick<HTMLElement, "focus">>(selector: string): E | null
    } | null
  }
}

const LOOK_AGAIN = 10 * 60_000
const ANSWER_WITHIN = 5000
const TAKE_OVER_WITHIN = 3000
const RELOAD_WITHIN = 10_000

/**
 * Asks the server for a new version. Fails without a connection, or without
 * an answer in ten seconds. A look can get lost while the server is there,
 * and the browser makes every later one wait for it: then it is enough that
 * the server answers something small.
 */
async function askServer(registration: Registration) {
  try {
    await inTime(registration.update(), ANSWER_WITHIN)
  } catch (reason) {
    if (!(reason instanceof TooLate)) throw reason
    const small = fetch("/sw.js", { method: "HEAD", cache: "no-store" })
    await inTime(small, ANSWER_WITHIN)
  }
}

/** Whether the code this page runs is the worker's (src/sw-update.ts). One
 *  that doesn't know the question, from before it, doesn't answer: no. */
function isCurrent(worker: Worker, entry: string): Promise<boolean> {
  return new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel()
    const answer = (yes: boolean) => {
      clearTimeout(timer)
      port1.close()
      resolve(yes)
    }
    const timer = setTimeout(answer, ANSWER_WITHIN, false)
    port1.onmessage = ({ data }) => answer(data === true)
    worker.postMessage({ type: "IS_THIS_YOURS", entry }, [port2])
  })
}

/**
 * Offers each new version once: when it has installed, or when it was
 * waiting already. The browser itself looks for one only when a page loads,
 * and an app kept open never does that, so coming back to it looks too.
 * Returns the look you ask for yourself (refresh, below): it fails without a
 * connection, and offers a version you closed the toast of once more.
 */
export function watchForUpdate(
  registration: Registration,
  entry: string,
  offer: Offer,
  signal: AbortSignal,
  page: Page = document,
  now: () => number = Date.now
): Look {
  let offered: Worker | null = null
  let looked = now()

  const check = async () => {
    const { active, installing, waiting } = registration
    // Without an active one this is the first install, not an update. One
    // that is installing is newer than the one that waits: its turn comes.
    // Out of sight (a tab behind others, a page drawn ahead) it can wait.
    if (!active || installing || page.visibilityState !== "visible") return
    const done = () =>
      signal.aborted || waiting === offered || waiting !== registration.waiting
    if (!waiting || done()) return
    if ((await isCurrent(waiting, entry)) || done()) return
    offered = waiting
    offer(async () => {
      // Without a connection the reload would leave you with nothing, and
      // the version you have would be gone: this fails first.
      await askServer(registration)
      await takeOver(registration)
    })
  }
  const look = async () => {
    looked = now()
    // Offline, or the deploy is just under way: next time.
    await registration.update().catch(() => null)
    await check()
  }
  const watchInstall = () => {
    const worker = registration.installing
    worker?.addEventListener("statechange", () => {
      if (worker.state === "installed") void check()
    })
  }
  const onVisible = () => {
    if (page.visibilityState !== "visible") return
    void (now() - looked < LOOK_AGAIN ? check() : look())
  }

  registration.addEventListener("updatefound", watchInstall, { signal })
  page.addEventListener("visibilitychange", onVisible, { signal })
  watchInstall()
  // One that waited already may be older than this page, which came from the
  // network just now: look for the page's own first.
  if (registration.waiting) void look()

  return async () => {
    looked = now()
    offered = null
    await askServer(registration)
    await check()
    const { installing, waiting } = registration
    if (installing)
      return (await isCurrent(installing, entry)) ? null : installing
    return offered === waiting ? offered : null
  }
}

/** Lets the waiting worker take over. Resolves when it has, or after a
 *  while: the reload gets the new version from the network either way. */
export function takeOver({ waiting }: Registration): Promise<void> {
  // Another window did it already.
  if (!waiting) return Promise.resolve()
  return new Promise((resolve) => {
    waiting.addEventListener("statechange", () => resolve(), { once: true })
    setTimeout(resolve, TAKE_OVER_WITHIN)
    waiting.postMessage({ type: "SKIP_WAITING" })
  })
}

/** One toast for a new version, whatever it is at. */
const UPDATE = "update"

/** The toast. It stays until you tap Update or close it. */
export function offerUpdate(
  update: () => Promise<void>,
  toasts: Pick<typeof toast, "add" | "update"> = toast,
  page: Tapped = window
) {
  const id = UPDATE
  const ask = (title: string, action: string) => ({
    title,
    type: undefined,
    actionProps: { children: action, onClick: () => void onClick() },
  })
  const ready = ask("A new version is ready", "Update")
  const onClick = async () => {
    // The button goes now, and focus with it: it stays in the toast.
    page.document.activeElement
      ?.closest<HTMLElement>("[data-slot=toast]")
      ?.focus({ preventScroll: true })
    toasts.update(id, {
      title: "Updating…",
      type: "loading",
      actionProps: undefined,
      timeout: 0,
    })
    try {
      await update()
    } catch {
      toasts.update(id, ask("Couldn't update. Are you online?", "Try again"))
      return
    }
    page.location.reload()
    // Still here? A page with something typed in it asks before it goes, and
    // you may have said stay.
    setTimeout(() => toasts.update(id, ready), RELOAD_WITHIN)
  }
  toasts.add({ id, ...ready })
}

/** After a look by hand: a new version takes a while to arrive on a phone.
 *  The offer takes this toast's place. */
function sayComing(worker: Worker, toasts: Pick<typeof toast, "add">) {
  const say = () => {
    if (worker.state === "installing")
      toasts.add({
        id: UPDATE,
        title: "Getting a new version…",
        type: "loading",
      })
    if (worker.state === "redundant")
      toasts.add({
        id: UPDATE,
        title: "Couldn't get the new version.",
        type: "error",
      })
  }
  say()
  if (worker.state === "installing")
    worker.addEventListener("statechange", say, { once: true })
}

/** Set while the page watches: a browser without workers has none. */
let lookNow: Look | undefined

/** The last "Couldn't refresh", which may still show. */
let complaint: string | undefined

/**
 * Refresh, by hand (components/shell/refresh.ts): looks for a new version,
 * then runs the screen's loaders again. Resolves to whether all is up to
 * date. A new version, a screen that failed and a missing connection say so
 * themselves. Without a connection, or an answer, what was loaded stays:
 * looking comes first, and fails.
 */
export async function refresh(
  router: Router,
  look: Look | undefined = lookNow,
  toasts: Pick<typeof toast, "add" | "close"> = toast
): Promise<boolean> {
  // It is over now. Failing again is a new toast: the same words in the same
  // one are neither seen nor read out.
  if (complaint) toasts.close(complaint)
  complaint = undefined
  try {
    const newer = await look?.()
    if (look) connection.answered()
    if (newer) sayComing(newer, toasts)
    await inTime(router.invalidate({ sync: true }))
    // What a page asked for itself: it says so when that doesn't come.
    if (!(await inTime(lookAgain()))) throw new Error("It didn't come.")
    const failed = router.state.matches.some(({ status }) => status === "error")
    return !newer && !failed
  } catch {
    complaint = toasts.add({
      title: "Couldn't refresh. Are you online?",
      type: "error",
    })
    return false
  }
}

type Goes = {
  subscribe(
    type: "onBeforeLoad",
    listener: (event: {
      fromLocation?: object
      toLocation: { href: string }
      pathChanged: boolean
    }) => void
  ): () => void
  navigate(options: {
    href: string
    reloadDocument: true
    replace: true
    ignoreBlocker: true
  }): Promise<void> | void
}
type Container = EventTarget & { controller: Worker | null }

/**
 * A window that another one left behind: the new version took over there, and
 * this one's files are gone from the server and the cache. At its next screen
 * it loads the new version, as an effect. Until then it stays as it is, with
 * what you typed, and longer when that comes along to the next screen
 * (DN-100). The screens beside a tab are here already (tab-swipe.tsx),
 * so a missing file alone would tell it too late.
 */
export function catchUp(
  entry: string,
  router: Goes,
  container: Container | undefined = navigator.serviceWorker as
    | Container
    | undefined,
  on: { onLine: boolean } = navigator,
  goes: () => void = pageGoes
): () => void {
  if (!container) return () => {}
  let isBehind = false
  let had = container.controller
  const onChange = async () => {
    const { controller } = container
    // The first one a page gets is no update.
    const isNew = had && controller && !(await isCurrent(controller, entry))
    had = controller
    if (isNew) isBehind = true
  }
  const onWorker = () => void onChange()
  container.addEventListener("controllerchange", onWorker)
  const forget = router.subscribe(
    "onBeforeLoad",
    ({ fromLocation, toLocation: { href }, pathChanged }) => {
      if (!isBehind || !fromLocation || !pathChanged || !on.onLine) return
      if (carriesWords()) return
      // Whether to leave what you typed was asked by now. The browser would
      // ask again, where "stay" keeps the page and loses the text; and once
      // more when the router reloads for a file that is gone.
      goes()
      // The router puts the address in the history right after this; the
      // page takes that entry's place.
      queueMicrotask(
        () =>
          void router.navigate({
            href,
            reloadDocument: true,
            replace: true,
            ignoreBlocker: true,
          })
      )
    }
  )
  return () => {
    container.removeEventListener("controllerchange", onWorker)
    forget()
  }
}

/** Watches once the page's service worker is there, as an effect. */
export function startWatching(
  entry: string,
  offer: Offer,
  container:
    | { ready: Promise<Registration> }
    | undefined = navigator.serviceWorker,
  page?: Page
): () => void {
  const stopped = new AbortController()
  void container?.ready.then((registration) => {
    const look = watchForUpdate(
      registration,
      entry,
      offer,
      stopped.signal,
      page
    )
    if (!stopped.signal.aborted) lookNow = look
  })
  return () => {
    stopped.abort()
    lookNow = undefined
  }
}
