// Whether there is a connection, and how old what you see is (DN-26). What
// it looks like: components/shell/offline-bar.tsx.

export type Connection = {
  /** `back`: for a moment, so that you know. */
  is: "online" | "offline" | "silent" | "back"
  /** When the oldest of what this screen shows came from our server. */
  loadedAt: number | null
}

export const OFFLINE = "Changes here need a connection."
/** Its id, once on a screen: what is off for it is described by it. */
export const OFFLINE_WHY = "offline-why"

type Host = Pick<EventTarget, "addEventListener" | "removeEventListener"> & {
  navigator: { onLine: boolean }
  location: { pathname: string }
}

const START: Connection = { is: "online", loadedAt: null }
export const BACK_MS = 3000

export function newConnection(host: () => Host = () => window) {
  let state = START
  /** Our server didn't answer, though the device has a network. */
  let isSilent = false
  let screen = ""
  const times = new Map<string, number>()
  let timer: ReturnType<typeof setTimeout> | undefined
  const listeners = new Set<() => void>()

  function set(next: Connection) {
    if (next.is === state.is && next.loadedAt === state.loadedAt) return
    state = next
    for (const listener of listeners) listener()
  }

  function look() {
    const { navigator, location } = host()
    if (location.pathname !== screen) {
      screen = location.pathname
      times.clear()
    }
    const loadedAt = times.size > 0 ? Math.min(...times.values()) : null
    const isAway = !navigator.onLine || isSilent
    if (isAway) {
      clearTimeout(timer)
      timer = undefined
      return set({ is: navigator.onLine ? "silent" : "offline", loadedAt })
    }
    if (state.is === "online") return set({ is: "online", loadedAt })
    timer ??= setTimeout(() => {
      timer = undefined
      set({ ...state, is: "online" })
    }, BACK_MS)
    set({ is: "back", loadedAt })
  }

  /** The device says so: what our server did before is over. */
  function changed() {
    isSilent = false
    look()
  }

  return {
    state: () => state,
    /** What the server draws, and so what the page starts with. */
    first: () => START,
    subscribe: (listener: () => void) => {
      if (listeners.size === 0) {
        host().addEventListener("online", changed)
        host().addEventListener("offline", changed)
      }
      listeners.add(listener)
      look()
      return () => {
        listeners.delete(listener)
        if (listeners.size > 0) return
        host().removeEventListener("online", changed)
        host().removeEventListener("offline", changed)
      }
    },
    /** When what this screen shows came, if that is not now. */
    asOf: () =>
      ["offline", "silent"].includes(state.is) ? state.loadedAt : null,
    /** Our server did, whatever it said. */
    answered() {
      if (isSilent) changed()
    },
    /** Another screen: what the last one showed is no matter here. */
    look,
    /** `what` came, now or, `isKept`, at an earlier time. */
    loaded(what: string, at: number, isKept: boolean) {
      isSilent = isKept && host().navigator.onLine
      look()
      times.set(what, at)
      look()
    },
  }
}

/** The app's own. */
export const connection = newConnection()
