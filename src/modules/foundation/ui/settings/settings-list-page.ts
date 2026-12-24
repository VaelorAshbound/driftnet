// What the list of sections shows (DN-22). It remembers it while the app is
// open, so that a section you open from it is there at once. The legal name
// is never in it, only whether there is one.
import { signInFor } from "#/lib/sign-in-page"
import type { SectionName, Settings } from "../../contract"
import { type PageHost, watchPage } from "../page-watch"
import { callApi } from "../rpc-call"
import type { Stored } from "./draft"
import { SECTIONS, type SectionId } from "./sections"
import { summary } from "./words"

export const TRY_AGAIN = "settings-again"
/** The page itself (shell/screen.tsx). */
export const MAIN = "main"

export type ListState = {
  settings: Settings | null
  failed: boolean
  offline: boolean
  focus: { field: string } | null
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

/** Of each section the later version. */
function newest(old: Settings, now: Settings): Settings {
  const later = <S extends SectionName>(id: S): Settings[S] =>
    now[id].version < old[id].version ? old[id] : now[id]
  return {
    identity: later("identity"),
    company: later("company"),
    offers: later("offers"),
    goals: later("goals"),
    schedule: later("schedule"),
    isLegalNameSet: old.isLegalNameSet || now.isLegalNameSet,
  }
}

export function settingsListPage({
  api = callApi,
}: { api?: typeof callApi } = {}) {
  let state: ListState = {
    settings: null,
    failed: false,
    offline: false,
    focus: null,
  }
  let host: PageHost | undefined
  /** The last time it was asked what to show: an older answer is late. */
  let loads = 0
  const listeners = new Set<() => void>()
  const set = (next: Partial<ListState>) => {
    state = { ...state, ...next }
    for (const listener of listeners) listener()
  }

  /** An answer may be older than what a save told since. */
  function put(settings: Settings) {
    set({
      settings: state.settings ? newest(state.settings, settings) : settings,
    })
  }

  /** Whether it came. */
  async function load(): Promise<boolean> {
    const mine = ++loads
    set({ failed: false })
    const got = await api((ours) => ours.settings.get())
    if (mine !== loads) return true
    if (got.kind === "done") {
      put(got.value)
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

  /** After a load that failed. Its button goes, so the focus has to. */
  async function tryAgain() {
    await load()
    set({ focus: { field: state.failed ? TRY_AGAIN : MAIN } })
  }

  return {
    state: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    },
    watch(on: PageHost) {
      host = on
      // From the last visit: the title has the focus now.
      set({ focus: null })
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
    tryAgain: () => void tryAgain(),
    /** A section's page asked, and this is what came. */
    put,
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
