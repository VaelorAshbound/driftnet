// DN-13: light, dark or the system's, chosen on this device. One switch sets
// the class on <html> that sets color-scheme (src/styles/app.css), so
// light-dark() and Tailwind's dark: always agree (tokens.md, rule 3), and
// the browser's theme colour follows. The root route runs themeScript()
// before the first paint and watchTheme() after hydration.

export const THEMES = ["system", "light", "dark"] as const
export type Theme = (typeof THEMES)[number]

/** Where the choice is kept: this device only, never the account. */
export const THEME_KEY = "driftnet.theme"
/** Sent on the window when this tab changes the theme. */
export const THEME_EVENT = "driftnet:theme"

export interface ThemeColors {
  light: string
  dark: string
}

/** A theme-color tag, as much of it as the theme uses. */
interface ThemeMeta {
  name: string
  content: string
  setAttribute(name: string, value: string): void
  before(node: ThemeMeta): void
  remove(): void
}

/** The parts of `window` the theme touches (fakes in the tests). */
export interface ThemeHost {
  localStorage: { getItem(key: string): string | null }
  matchMedia(query: string): { matches: boolean }
  document: {
    documentElement: {
      classList: { toggle(token: string, force: boolean): unknown }
    }
    querySelector(selector: string): ThemeMeta | null
    createElement(tag: "meta"): ThemeMeta
    startViewTransition?(update: () => unknown): unknown
  }
}

/**
 * Puts the stored theme on the page. Runs as an inline script before the
 * first paint (themeScript), so it must stand alone: no imports, nothing
 * from this module, the key written out (a test checks it is THEME_KEY).
 */
export function applyTheme(host: ThemeHost, colors: ThemeColors): void {
  let stored: string | null
  try {
    stored = host.localStorage.getItem("driftnet.theme")
  } catch {
    // Storage refused (private mode, blocked): follow the system.
    stored = null
  }
  const chosen = stored === "light" || stored === "dark"
  const dark = chosen
    ? stored === "dark"
    : host.matchMedia("(prefers-color-scheme: dark)").matches
  const doc = host.document
  const classes = doc.documentElement.classList
  classes.toggle("dark", dark)
  classes.toggle("light", !dark)
  // The browser takes the first theme-color tag whose media matches. The
  // root route's two (one per scheme) belong to React, which re-adds any
  // it finds changed while hydrating; so a chosen theme adds its own tag,
  // with no media, in front of them, and system mode removes it.
  let tag = doc.querySelector('meta[name="theme-color"][data-theme]')
  if (!chosen) {
    tag?.remove()
    return
  }
  if (!tag) {
    tag = doc.createElement("meta")
    tag.name = "theme-color"
    tag.setAttribute("data-theme", "")
    doc.querySelector('meta[name="theme-color"]')?.before(tag)
  }
  tag.content = dark ? colors.dark : colors.light
}

/** applyTheme as the source of an inline script, for <ScriptOnce>. */
export function themeScript(colors: ThemeColors): string {
  return `(${applyTheme.toString()})(window,${JSON.stringify(colors)})`
}

/** The stored choice; anything else, or no storage, is "system". */
export function readTheme(storage: ThemeHost["localStorage"]): Theme {
  try {
    const stored = storage.getItem(THEME_KEY)
    return THEMES.find((theme) => theme === stored) ?? "system"
  } catch {
    return "system"
  }
}

/**
 * The window's stored choice. With storage blocked altogether, reading
 * `localStorage` itself throws, before readTheme can catch it.
 */
export function chosenTheme(host: Pick<ThemeHost, "localStorage">): Theme {
  try {
    return readTheme(host.localStorage)
  } catch {
    return "system"
  }
}

type WritableHost = ThemeHost &
  EventTarget & {
    localStorage: { setItem(key: string, value: string): void }
    setTimeout(handler: () => void, ms: number): unknown
  }

/** The longest the crossfade waits for `ready`: the page is frozen meanwhile. */
export const READY_WITHIN = 300

/**
 * Stores the choice and applies it, as a crossfade where the browser has
 * view transitions (a rare, chosen change). The crossfade's new snapshot
 * waits for `ready`, at most READY_WITHIN ms, and a failed `ready` only
 * ends the wait: the T9 switch will pass `() => wallpaperDecoded(window)`
 * (src/lib/wallpaper.ts) so the fade ends on the new wallpaper. False when
 * the browser refuses storage: nothing changes then, so the page never
 * shows a choice it would forget.
 */
export function setTheme(
  host: WritableHost,
  theme: Theme,
  colors: ThemeColors,
  ready?: () => Promise<unknown>
): boolean {
  try {
    host.localStorage.setItem(THEME_KEY, theme)
  } catch {
    return false
  }
  // The event goes out once the theme is on the page: a view transition
  // runs its update after the next frame, not straight away.
  const update = () => {
    applyTheme(host, colors)
    host.dispatchEvent(new Event(THEME_EVENT))
  }
  if (host.document.startViewTransition)
    host.document.startViewTransition(() => {
      update()
      if (!ready) return undefined
      return Promise.race([
        Promise.resolve()
          .then(ready)
          .then(
            () => {},
            () => {}
          ),
        new Promise<void>((done) => host.setTimeout(done, READY_WITHIN)),
      ])
    })
  else update()
  return true
}

type WatchedHost = Omit<ThemeHost, "matchMedia"> &
  EventTarget & {
    matchMedia(query: string): { matches: boolean } & EventTarget
  }

/**
 * Keeps the page in step after load: the system's scheme changing (it only
 * matters in system mode) and a choice made in another tab. Returns the
 * stop function.
 */
export function watchTheme(host: WatchedHost, colors: ThemeColors) {
  const media = host.matchMedia("(prefers-color-scheme: dark)")
  const update = () => applyTheme(host, colors)
  const onStorage = (event: Event) => {
    // key is null when another tab clears all storage.
    const key: unknown = Reflect.get(event, "key")
    if (key === null || key === THEME_KEY) update()
  }
  media.addEventListener("change", update)
  host.addEventListener("storage", onStorage)
  return () => {
    media.removeEventListener("change", update)
    host.removeEventListener("storage", onStorage)
  }
}
