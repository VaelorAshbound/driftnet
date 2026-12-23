import { describe, expect, test } from "vite-plus/test"
import { isUnder, slideScreen } from "./slide.ts"

describe("isUnder", () => {
  test.each([
    ["/more", "/"],
    ["/more/jobs", "/more"],
    ["/more/jobs", "/"],
    ["/more/jobs/42", "/more"],
    ["/leads/42", "/leads"],
    ["/no-such-page", "/"],
  ])("%s is under %s", (page, other) => {
    expect(isUnder(page, other)).toBe(true)
    expect(isUnder(other, page)).toBe(false)
  })

  test.each([
    ["/leads", "/"],
    ["/leads", "/inbox"],
    ["/more", "/leads"],
    ["/leads/42", "/"],
    ["/more/jobs", "/more/costs"],
    ["/more/jobs", "/more/job"],
    ["/more", "/more"],
  ])("%s and %s stand side by side", (page, other) => {
    expect(isUnder(page, other)).toBe(false)
    expect(isUnder(other, page)).toBe(false)
  })
})

type Place = { __TSR_index: number; tab?: true | undefined }

/** A window 400px wide where screens come and go. What moves is written
 *  down as "part from > to in ms". */
function app(slides = true) {
  const moves: string[] = []
  const ends: ((how: "done" | "cancelled") => void)[] = []
  const layers: object[] = []
  let onNavigate: ((event: object) => void) | undefined
  const part = (name: string) => ({
    offsetWidth: 400,
    animate(frames: { translate: string[] }, { duration = 0 }) {
      moves.push(`${name} ${frames.translate.join(" > ")} in ${duration}`)
      const finished = new Promise((done, cancelled) =>
        ends.push((how) => (how === "done" ? done : cancelled)(null))
      )
      // As the browsers do: a cancelled animation is no unhandled error.
      finished.catch(() => null)
      return { finished }
    },
  })
  const stripped: string[] = []
  const page = {
    location: { pathname: "/" },
    history: { state: { __TSR_index: 0 } as Place | null },
    scrollY: 0,
    matchMedia: (query: string) => ({
      matches:
        slides &&
        query === "(width < 64rem) and (prefers-reduced-motion: no-preference)",
    }),
    navigation: {
      addEventListener: (_: "navigate", listener: typeof onNavigate) =>
        (onNavigate = listener),
      removeEventListener: () => (onNavigate = undefined),
    },
    document: {
      importNode: () => ({
        ...part("old"),
        querySelectorAll: () => [
          { removeAttribute: (name: string) => stripped.push(name) },
        ],
      }),
      createElement: () => ({
        ...part("window"),
        dataset: {},
        appendChild: () => null,
        remove() {
          layers.splice(layers.indexOf(this), 1)
        },
      }),
      querySelector: () => layers[0],
      body: { appendChild: (layer: object) => layers.push(layer) },
    },
  }
  let leave: (() => void) | undefined
  const entries = [page.history.state]
  /** To another address, as React does it; `native`: after the browser's
   *  own slide; `tab`: by the tab bar; `step`: through the history; `known`:
   *  not to a place the router never saw. */
  const go = async (
    path: string,
    {
      native = false,
      screen = true,
      tab,
      step,
      known = true,
    }: {
      native?: boolean
      screen?: boolean
      tab?: true
      step?: -1 | 1
      known?: boolean
    } = {}
  ) => {
    moves.length = 0
    onNavigate?.({ hasUAVisualTransition: native })
    page.location.pathname = path
    const at = (page.history.state?.__TSR_index ?? 0) + (step ?? 1)
    if (!step) entries[at] = { __TSR_index: at, tab }
    page.history.state = known ? (entries[at] ?? null) : null
    leave?.()
    const next = { ...part("box"), firstElementChild: part("new") }
    leave = slideScreen(
      screen ? (next as unknown as HTMLElement) : null,
      page as unknown as typeof window
    )
    await Promise.resolve()
    return moves
  }
  return { go, page, layers, ends, stripped, heard: () => onNavigate }
}

describe("slideScreen", () => {
  test("the first screen just is there", async () => {
    const { go, layers } = app()
    expect(await go("/more")).toEqual([])
    expect(layers).toEqual([])
  })

  test("deeper: in from the right, the old one a tenth to the left", async () => {
    const { go } = app()
    await go("/")
    expect(await go("/more")).toEqual([
      "old 0px > 360px in 450",
      "new 400px > 0px in 450",
      "window 0px > -400px in 450",
    ])
  })

  test("back: out to the right and faster, the one under it a tenth", async () => {
    const { go } = app()
    await go("/more/jobs")
    expect(await go("/more")).toEqual([
      "box -400px > 0px in 300",
      "new 360px > 0px in 300",
      "window 0px > 400px in 300",
    ])
  })

  test("the old screen is only to look at, where it was scrolled to, and goes at the end", async () => {
    for (const how of ["done", "cancelled"] as const) {
      const { go, page, layers, ends, stripped } = app()
      await go("/more")
      page.scrollY = 150
      await go("/more/jobs")
      expect(layers).toMatchObject([
        { inert: true, ariaHidden: "true", scrollTop: 150 },
      ])
      expect(stripped).toEqual(["id", "data-screen-name"])
      for (const end of ends) end(how)
      await new Promise((done) => setTimeout(done))
      expect(layers).toEqual([])
    }
  })

  test("a move during a slide: one old screen at a time", async () => {
    const { go, layers } = app()
    await go("/")
    await go("/more")
    await go("/more/jobs")
    expect(layers).toHaveLength(1)
  })

  test("side by side, or where nothing should move: none", async () => {
    const tabs = app()
    await tabs.go("/more/jobs")
    expect(await tabs.go("/leads")).toEqual([])
    const still = app(false)
    await still.go("/")
    expect(await still.go("/more")).toEqual([])
  })

  test("by the tab bar none, nor back and forward over it; around it, yes", async () => {
    const { go } = app()
    await go("/more/jobs")
    expect(await go("/", { tab: true })).toEqual([])
    expect(await go("/more/jobs", { step: -1 })).toEqual([])
    expect(await go("/", { step: 1 })).toEqual([])
    expect(await go("/more")).toHaveLength(3)
    expect(await go("/", { step: -1 })).toHaveLength(3)
  })

  test("to and from a place the router never saw (a #hash typed by hand)", async () => {
    const { go } = app()
    await go("/more/jobs")
    expect(await go("/more", { known: false })).toHaveLength(3)
    expect(await go("/more/jobs")).toHaveLength(3)
  })

  test("after the browser's own slide none, and the next one again", async () => {
    const { go } = app()
    await go("/more/jobs")
    expect(await go("/more", { native: true })).toEqual([])
    expect(await go("/")).toHaveLength(3)
  })

  test("to a page without a screen, and on from there: none", async () => {
    const { go, heard } = app()
    await go("/more")
    expect(await go("/more/plain", { screen: false })).toEqual([])
    expect(heard()).toBeUndefined()
    expect(await go("/")).toEqual([])
  })

  test("a browser without the Navigation API slides all the same", async () => {
    const { go, page } = app()
    Object.assign(page, { navigation: undefined })
    await go("/")
    expect(await go("/more")).toHaveLength(3)
  })
})
