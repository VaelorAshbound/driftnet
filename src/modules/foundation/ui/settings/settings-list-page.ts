// What the list of sections shows (DN-22). It remembers it while the app is
// open, so that a section you open from it is there at once. The legal name
// is never in it, only whether there is one.
import { signInFor } from "#/lib/sign-in-page"
import type { Settings } from "../../contract"
import { type PageHost, watchPage } from "../page-watch"
import { callApi } from "../rpc-call"
import type { Stored } from "./draft"
import { SECTIONS, type SectionId } from "./sections"
import { summary } from "./words"

export type ListState = {
  settings: Settings | null
  failed: boolean
  offline: boolean
}

export type SettingsList = ReturnType<typeof settingsListPage>

/** Each section in one line; null where it isn't set. */
export const linesOf = (settings: Settings) =>
  SECTIONS.map(({ id, title, purpose }) => {
    const value =
      id === "legal"
        ? settings.isLegalNameSet
          ? { legalName: "" }
          : null
        : settings[id].value
    return { id, title, purpose, line: summary(id, value as never) }
  })

export function settingsListPage({
  api = callApi,
}: { api?: typeof callApi } = {}) {
  let state: ListState = { settings: null, failed: false, offline: false }
  let host: PageHost | undefined
  /** The last time it was asked what to show: an older answer is late. */
  let loads = 0
  const listeners = new Set<() => void>()
  const set = (next: Partial<ListState>) => {
    state = { ...state, ...next }
    for (const listener of listeners) listener()
  }

  /** Whether it came. */
  async function load(): Promise<boolean> {
    const mine = ++loads
    set({ failed: false })
    const got = await api((ours) => ours.settings.get())
    if (mine !== loads) return true
    if (got.kind === "done") {
      set({ settings: got.value })
      return true
    }
    if (got.kind === "signed-out") {
      // The same way out as session-watch.ts.
      const { pathname = "/", search = "" } = host?.location ?? {}
      host?.location.replace(signInFor(`${pathname}${search}`, "signed-out"))
      return true
    }
    // What is there already stays.
    set({ failed: state.settings === null })
    return false
  }

  return {
    state: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    watch(on: PageHost) {
      host = on
      const stop = watchPage(on, {
        offline: (offline) => set({ offline }),
        look: load,
      })
      return () => {
        stop()
        loads += 1
        host = undefined
      }
    },
    tryAgain: () => void load(),
    /** A section's page asked, and this is what came. */
    put: (settings: Settings) => set({ settings }),
    /** A section was saved. */
    saved<S extends SectionId>(id: S, value: Stored[S], version: number) {
      if (!state.settings) return
      const change =
        id === "legal" ? { isLegalNameSet: true } : { [id]: { value, version } }
      set({ settings: { ...state.settings, ...change } })
    },
  }
}

/** The app's own. */
export const settingsList = settingsListPage()
