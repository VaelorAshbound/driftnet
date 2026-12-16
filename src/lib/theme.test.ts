import { runInNewContext } from "node:vm"
import { describe, expect, test } from "vite-plus/test"
import {
  THEME_EVENT,
  THEME_KEY,
  applyTheme,
  chosenTheme,
  readTheme,
  setTheme,
  themeScript,
  watchTheme,
  type Theme,
} from "./theme.ts"

// DN-13 T2. The theme is stored on the device and put on <html> before the
// first paint: the .dark or .light class (which sets color-scheme, so
// light-dark() and Tailwind's dark: agree) and the browser's theme colour.
const COLORS = { light: "#ebe3f3", dark: "#07070b" }

class FakeMedia extends EventTarget {
  constructor(public matches: boolean) {
    super()
  }
  flip(matches: boolean) {
    this.matches = matches
    this.dispatchEvent(new Event("change"))
  }
}

// A theme-color tag: the browser uses the first one whose media matches.
class FakeMeta {
  name = ""
  media = ""
  content = ""
  attributes = new Set<string>()
  constructor(private list: FakeMeta[]) {}
  setAttribute(name: string) {
    this.attributes.add(name)
  }
  before(node: FakeMeta) {
    this.list.splice(this.list.indexOf(this), 0, node)
  }
  remove() {
    this.list.splice(this.list.indexOf(this), 1)
  }
}

function fakeWindow(stored: string | null, systemDark: boolean) {
  const store = new Map<string, string>()
  if (stored !== null) store.set(THEME_KEY, stored)
  const classes = new Set<string>()
  // The root route's two tags, which React owns: the theme never edits them.
  const metas: FakeMeta[] = []
  for (const scheme of ["light", "dark"] as const) {
    const meta = new FakeMeta(metas)
    Object.assign(meta, {
      name: "theme-color",
      media: `(prefers-color-scheme: ${scheme})`,
      content: COLORS[scheme],
    })
    metas.push(meta)
  }
  const media = new FakeMedia(systemDark)
  // Timers only run when a test fires them.
  const timers: { ms: number; fire: () => void }[] = []
  const host = Object.assign(new EventTarget(), {
    setTimeout: (fire: () => void, ms: number) => timers.push({ ms, fire }),
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => void store.set(key, value),
    },
    matchMedia: (query: string) => {
      if (query !== "(prefers-color-scheme: dark)") throw new Error(query)
      return media
    },
    document: {
      documentElement: {
        classList: {
          toggle: (token: string, force: boolean) => {
            if (force) classes.add(token)
            else classes.delete(token)
            return force
          },
        },
      },
      querySelector: (selector: string) => {
        if (selector === 'meta[name="theme-color"]') return metas[0] ?? null
        if (selector === 'meta[name="theme-color"][data-theme]')
          return metas.find((m) => m.attributes.has("data-theme")) ?? null
        throw new Error(selector)
      },
      createElement: (tag: string) => {
        if (tag !== "meta") throw new Error(tag)
        return new FakeMeta(metas)
      },
    },
  })
  const seen = () => ({
    classes: [...classes].sort(),
    metas: metas.map((m) => {
      const scheme = /(light|dark)/.exec(m.media)?.[1] ?? "any"
      return `${m.name} ${scheme} ${m.content}`
    }),
  })
  return { host, store, media, seen, timers }
}

const own = [
  `theme-color light ${COLORS.light}`,
  `theme-color dark ${COLORS.dark}`,
]
// Chosen: one more tag, first, with no media: the browser uses it always.
const light = {
  classes: ["light"],
  metas: [`theme-color any ${COLORS.light}`, ...own],
}
const dark = {
  classes: ["dark"],
  metas: [`theme-color any ${COLORS.dark}`, ...own],
}
// System: only the root route's tags, so the browser picks by scheme.
const both = (classes: string[]) => ({ classes, metas: own })

describe("applyTheme", () => {
  test.each([
    { stored: "light", systemDark: false, want: light },
    { stored: "light", systemDark: true, want: light },
    { stored: "dark", systemDark: false, want: dark },
    { stored: "dark", systemDark: true, want: dark },
    { stored: "system", systemDark: false, want: both(["light"]) },
    { stored: "system", systemDark: true, want: both(["dark"]) },
    { stored: null, systemDark: true, want: both(["dark"]) },
    { stored: "sepia", systemDark: false, want: both(["light"]) },
  ])(
    "stored $stored, system dark $systemDark",
    ({ stored, systemDark, want }) => {
      const w = fakeWindow(stored, systemDark)
      applyTheme(w.host, COLORS)
      expect(w.seen()).toEqual(want)
    }
  )

  test("storage the browser refuses (private mode, blocked) means system", () => {
    const w = fakeWindow("light", true)
    w.host.localStorage.getItem = () => {
      throw new DOMException("denied", "SecurityError")
    }
    applyTheme(w.host, COLORS)
    expect(w.seen()).toEqual(both(["dark"]))
  })

  test("choosing again updates the one added tag", () => {
    const w = fakeWindow("light", false)
    applyTheme(w.host, COLORS)
    w.store.set(THEME_KEY, "dark")
    applyTheme(w.host, COLORS)
    expect(w.seen()).toEqual(dark)
  })

  test("a theme set earlier is replaced, not added to", () => {
    const w = fakeWindow("dark", false)
    applyTheme(w.host, COLORS)
    w.store.set(THEME_KEY, "system")
    applyTheme(w.host, COLORS)
    expect(w.seen()).toEqual(both(["light"]))
  })
})

describe("themeScript", () => {
  // It runs as an inline script in <head>, before the page's modules: it
  // must stand alone, with nothing from this module in scope.
  test("runs on its own and applies the stored theme", () => {
    const w = fakeWindow("dark", false)
    runInNewContext(themeScript(COLORS), { window: w.host })
    expect(w.seen()).toEqual(dark)
  })

  test("cannot close its <script> tag", () => {
    expect(themeScript(COLORS)).not.toMatch(/<\/script|<!--/i)
  })
})

describe("readTheme", () => {
  test.each([
    ["light", "light"],
    ["dark", "dark"],
    ["system", "system"],
    [null, "system"],
    ["", "system"],
    ["DARK", "system"],
  ] as const)("stored %s reads as %s", (stored, want) => {
    expect(readTheme(fakeWindow(stored, false).host.localStorage)).toBe(want)
  })

  test("storage the browser refuses reads as system", () => {
    const refused = {
      getItem: (): string | null => {
        throw new DOMException("denied", "SecurityError")
      },
    }
    expect(readTheme(refused)).toBe("system")
  })
})

describe("chosenTheme", () => {
  test("reads the window's stored choice", () => {
    expect(chosenTheme(fakeWindow("dark", false).host)).toBe("dark")
  })

  test("a window that refuses its storage altogether reads as system", () => {
    const blocked = {
      get localStorage(): Storage {
        throw new DOMException("denied", "SecurityError")
      },
    }
    expect(chosenTheme(blocked)).toBe("system")
  })
})

describe("setTheme", () => {
  test.each(["light", "dark", "system"] as const)(
    "%s is stored, applied and announced in this tab",
    (theme: Theme) => {
      const w = fakeWindow(null, true)
      const announced: string[] = []
      w.host.addEventListener(THEME_EVENT, () => announced.push(theme))
      expect(setTheme(w.host, theme, COLORS)).toBe(true)
      expect(w.store.get(THEME_KEY)).toBe(theme)
      expect(w.seen()).toEqual({ light, dark, system: both(["dark"]) }[theme])
      expect(announced).toEqual([theme])
    }
  )

  test("storage the browser refuses: false, and nothing changes", () => {
    const w = fakeWindow(null, false)
    w.host.localStorage.setItem = () => {
      throw new DOMException("full", "QuotaExceededError")
    }
    expect(setTheme(w.host, "dark", COLORS)).toBe(false)
    applyTheme(w.host, COLORS)
    expect(w.seen()).toEqual(both(["light"]))
  })

  // A rare, chosen change: the old page fades into the new one instead of
  // every colour jumping at once (styles in app.css).
  test("crossfades through a view transition when the browser has one", () => {
    const w = fakeWindow(null, false)
    const inside: unknown[] = []
    Object.assign(w.host.document, {
      startViewTransition: (update: () => void) => {
        inside.push(w.seen())
        update()
        inside.push(w.seen())
      },
    })
    setTheme(w.host, "dark", COLORS)
    expect(inside).toEqual([both([]), dark])
  })

  // The new snapshot waits for the update's promise: with `ready`, the
  // crossfade ends on the new wallpaper, not on its flat colour.
  // The crossfade's new snapshot waits for the update's promise: with
  // `ready`, the fade ends on the new wallpaper, not on its flat colour.
  function transition(w: ReturnType<typeof fakeWindow>) {
    const returned: Promise<unknown>[] = []
    Object.assign(w.host.document, {
      startViewTransition: (update: () => Promise<unknown>) => {
        returned.push(update())
      },
    })
    return returned
  }

  test("the crossfade waits for ready, after the theme is on", async () => {
    const w = fakeWindow(null, false)
    const returned = transition(w)
    const order: string[] = []
    w.host.addEventListener(THEME_EVENT, () => order.push("announced"))
    let decoded = () => {}
    setTheme(w.host, "dark", COLORS, () => {
      order.push(`ready ${w.seen().classes.join(" ")}`)
      return new Promise<void>((done) => (decoded = done))
    })
    let settled = false
    void returned[0]?.then(() => (settled = true))
    await new Promise((done) => setTimeout(done, 0))
    expect(order).toEqual(["announced", "ready dark"])
    expect(settled).toBe(false)
    decoded()
    await returned[0]
    expect(settled).toBe(true)
  })

  test("a ready that hangs is given up after 300 ms", async () => {
    const w = fakeWindow(null, false)
    const returned = transition(w)
    setTheme(w.host, "dark", COLORS, () => new Promise(() => {}))
    expect(w.timers.map((timer) => timer.ms)).toEqual([300])
    w.timers[0]?.fire()
    await expect(returned[0]).resolves.toBeUndefined()
  })

  test.each([
    ["rejects", () => Promise.reject(new Error("decode"))],
    [
      "throws",
      () => {
        throw new Error("decode")
      },
    ],
  ])("a ready that %s still ends the crossfade", async (_, ready) => {
    const w = fakeWindow(null, false)
    const returned = transition(w)
    setTheme(w.host, "dark", COLORS, ready)
    await expect(returned[0]).resolves.toBeUndefined()
    expect(w.seen()).toEqual(dark)
  })

  test("without a view transition, ready is not waited for", () => {
    const w = fakeWindow(null, false)
    let asked = false
    setTheme(w.host, "dark", COLORS, () => {
      asked = true
      return new Promise(() => {})
    })
    expect(w.seen()).toEqual(dark)
    expect(asked).toBe(false)
  })

  // A real browser runs the update after the next frame, not inside
  // startViewTransition: whoever hears the event must see the new theme.
  test("announces the theme only once it is on the page", () => {
    const w = fakeWindow(null, false)
    let later = () => {}
    Object.assign(w.host.document, {
      startViewTransition: (update: () => void) => {
        later = update
      },
    })
    const heard: unknown[] = []
    w.host.addEventListener(THEME_EVENT, () => heard.push(w.seen()))
    setTheme(w.host, "dark", COLORS)
    expect(heard).toEqual([])
    later()
    expect(heard).toEqual([dark])
  })
})

describe("watchTheme", () => {
  test("follows the system while the theme is system", () => {
    const w = fakeWindow("system", false)
    applyTheme(w.host, COLORS)
    const stop = watchTheme(w.host, COLORS)
    w.media.flip(true)
    expect(w.seen()).toEqual(both(["dark"]))
    stop()
    w.media.flip(false)
    expect(w.seen()).toEqual(both(["dark"]))
  })

  test("a chosen theme ignores the system", () => {
    const w = fakeWindow("light", false)
    const stop = watchTheme(w.host, COLORS)
    w.media.flip(true)
    expect(w.seen()).toEqual(light)
    stop()
  })

  test("a change in another tab applies here", () => {
    const w = fakeWindow("system", false)
    const stop = watchTheme(w.host, COLORS)
    w.store.set(THEME_KEY, "dark")
    w.host.dispatchEvent(
      Object.assign(new Event("storage"), { key: THEME_KEY })
    )
    expect(w.seen()).toEqual(dark)
    w.store.set(THEME_KEY, "light")
    w.host.dispatchEvent(Object.assign(new Event("storage"), { key: "x" }))
    expect(w.seen()).toEqual(dark)
    // Clearing all storage in another tab sends key null.
    w.host.dispatchEvent(Object.assign(new Event("storage"), { key: null }))
    expect(w.seen()).toEqual(light)
    stop()
    w.store.set(THEME_KEY, "dark")
    w.host.dispatchEvent(
      Object.assign(new Event("storage"), { key: THEME_KEY })
    )
    expect(w.seen()).toEqual(light)
  })
})
