// DN-14 T6: "A new version is ready" (ADR 0002, "Updates"). A new service
// worker waits while the app is open, so an open screen never loses the
// files it still needs. This finds it, says so once, and changes over when
// you say so: the page never reloads by itself.
import { toast } from "#/components/ui/toast"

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

const LOOK_AGAIN = 10 * 60_000
const ANSWER_WITHIN = 5000
const TAKE_OVER_WITHIN = 3000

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
 * Returns what stops it.
 */
export function watchForUpdate(
  registration: Registration,
  entry: string,
  offer: Offer,
  page: Page = document,
  now: () => number = Date.now
): () => void {
  let offered: Worker | null = null
  let looked = now()

  const check = async () => {
    const { active, waiting } = registration
    // Without an active one this is the first install, not an update.
    if (!active || !waiting || waiting === offered) return
    if (await isCurrent(waiting, entry)) return
    if (stopped.signal.aborted || waiting === offered) return
    offered = waiting
    offer(() => takeOver(registration))
  }
  const onUpdateFound = () => {
    const worker = registration.installing
    worker?.addEventListener("statechange", () => {
      if (worker.state === "installed") void check()
    })
  }
  const onVisible = () => {
    if (page.visibilityState !== "visible") return
    void check()
    if (now() - looked < LOOK_AGAIN) return
    looked = now()
    // Offline, or the deploy is just under way: next time.
    registration.update().catch(() => null)
  }

  const stopped = new AbortController()
  const { signal } = stopped
  registration.addEventListener("updatefound", onUpdateFound, { signal })
  page.addEventListener("visibilitychange", onVisible, { signal })
  void check()
  return () => stopped.abort()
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

/** The toast. It stays until you tap Update or close it. */
export function offerUpdate(
  update: () => Promise<void>,
  toasts: Pick<typeof toast, "add" | "update"> = toast,
  page: { location: { reload(): void } } = window
) {
  const id = "update"
  const onClick = async () => {
    toasts.update(id, {
      title: "Updating…",
      type: "loading",
      actionProps: undefined,
      timeout: 0,
    })
    await update()
    page.location.reload()
  }
  toasts.add({
    id,
    title: "A new version is ready",
    actionProps: { children: "Update", onClick: () => void onClick() },
  })
}

/** Watches once the page's service worker is there; an effect. */
export function startWatching(
  entry: string,
  offer: Offer,
  container:
    | { ready: Promise<Registration> }
    | undefined = navigator.serviceWorker,
  page?: Page
): () => void {
  let gone = false
  let stop = () => {}
  void container?.ready.then((registration) => {
    if (!gone) stop = watchForUpdate(registration, entry, offer, page)
  })
  return () => {
    gone = true
    stop()
  }
}
