import { useState } from "react"
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router"
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vite-plus/test"
import { commands, page, userEvent } from "vite-plus/test/browser"
import { focusOnNavigation } from "#/components/shell/focus.ts"
import { Frame } from "#/components/shell/frame.tsx"
import { PageScreen, TabScreen } from "#/components/shell/screen.tsx"
import {
  axeBoth,
  frames,
  inTheme,
  render,
  slot,
  wallpaperReady,
  worstContrast,
} from "#test/browser/harness.ts"
import { errorReporter } from "./error-reporting.ts"
import { RouteError } from "./route-error.tsx"

// DN-14 T5: the error card (docs/design/screens.md §1, Error) in the frame.
const ID = "0193c4e2-5b1a-7f3d-8e21-4a6b9c0d7e15"
const SECRET = "password=hunter2 at src/db.ts:12"

/** Today, and Jobs, whose loader does what `load` says and whose screen
 *  throws while `crash.now` is set. */
async function app(load: () => Promise<unknown> | undefined, path = "/") {
  const crash = { now: false, frame: false }
  const root = createRootRoute({ component: Outlet })
  const frame = createRoute({
    getParentRoute: () => root,
    id: "_app",
    beforeLoad: () => {
      if (crash.frame) throw new Error(SECRET)
    },
    component: () => (
      <Frame>
        <Outlet />
      </Frame>
    ),
  })
  const today = createRoute({
    getParentRoute: () => frame,
    path: "/",
    component: function Today() {
      const [broken, setBroken] = useState(false)
      if (broken) throw new Error(SECRET)
      return (
        <TabScreen name="Today">
          <p>All clear</p>
          <button onClick={() => setBroken(true)}>Break</button>
        </TabScreen>
      )
    },
  })
  const jobs = createRoute({
    getParentRoute: () => frame,
    path: "/more/jobs",
    loader: () => load(),
    component: () => {
      if (crash.now) throw new Error(SECRET)
      return (
        <PageScreen name="Jobs">
          <p>Every job</p>
        </PageScreen>
      )
    },
  })
  const slow = createRoute({
    getParentRoute: () => frame,
    path: "/leads",
    loader: () => new Promise(() => {}),
  })
  const router = createRouter({
    routeTree: root.addChildren([frame.addChildren([today, jobs, slow])]),
    history: createMemoryHistory({ initialEntries: [path] }),
    defaultErrorComponent: RouteError,
  })
  const stop = focusOnNavigation(router, document)
  stops.push(stop)
  await router.load()
  render(<RouterProvider router={router} />)
  await expect.poll(() => document.querySelector("#main")).toBeTruthy()
  return { router, crash, open: () => router.history.push("/more/jobs") }
}

const stops: (() => void)[] = []
const retryLink = () => page.getByRole("link", { name: "Retry" })
const focused = () => document.activeElement

beforeEach(() => {
  // React and the router say on the console that an error was caught.
  vi.spyOn(console, "error").mockImplementation(() => {})
  vi.spyOn(console, "warn").mockImplementation(() => {})
})
afterEach(async () => {
  for (const stop of stops.splice(0)) stop()
  vi.restoreAllMocks()
  await page.viewport(400, 869)
  await commands.emulateMedia({ forcedColors: "none" })
  document.documentElement.style.fontSize = ""
  await inTheme("light")
})

/** The page's reporter answers with this id; what it was asked to report. */
function reporting(id: string | undefined = ID) {
  return vi.spyOn(errorReporter, "report").mockResolvedValue(id)
}

describe("a screen that fails to load", () => {
  test("says which one, reports its route and shows the report's id", async () => {
    const report = reporting()
    const { open } = await app(() => Promise.reject(new Error(SECRET)))
    open()
    await expect
      .element(
        page.getByRole("heading", { level: 2, name: "Jobs didn't load" })
      )
      .toBeVisible()
    await expect.element(page.getByText(ID)).toBeVisible()
    expect(report).toHaveBeenCalledTimes(1)
    expect(report.mock.calls[0]?.[0]).toMatchObject({
      kind: "boundary",
      route: "/more/jobs",
      routeId: "/_app/more/jobs",
      message: `Error: ${SECRET}`,
    })
    expect(document.body.textContent).not.toContain("hunter2")
    // The frame stands, and focus is where every screen puts it.
    expect(document.querySelector('[data-slot="tab-bar"]')).toBeTruthy()
    expect(focused()?.textContent).toBe("Jobs")
    // Said once: the id, which comes later, isn't part of the alert.
    const alert = page.getByRole("alert").element()
    expect(alert.textContent).toContain("Jobs didn't load")
    expect(alert.textContent).not.toContain(ID)
  })

  test("the id moves nothing when it comes, and no id is no line", async () => {
    let answer = (_id: string | undefined) => {}
    vi.spyOn(errorReporter, "report").mockReturnValue(
      new Promise((resolve) => {
        answer = resolve
      })
    )
    const { open } = await app(() => Promise.reject(new Error(SECRET)))
    open()
    await expect.element(retryLink()).toBeVisible()
    await frames()
    const before = retryLink().element().getBoundingClientRect().top
    expect(document.body.textContent).not.toContain("Request id")
    answer(ID)
    await expect.element(page.getByText(ID)).toBeVisible()
    expect(retryLink().element().getBoundingClientRect().top).toBe(before)
  })

  test("Retry loads it again: busy meanwhile, then the screen with focus", async () => {
    reporting()
    let finish = () => {}
    const load = vi
      .fn<() => Promise<unknown>>()
      .mockRejectedValueOnce(new Error(SECRET))
      .mockReturnValueOnce(
        new Promise<void>((resolve) => {
          finish = resolve
        })
      )
    const { open } = await app(load)
    open()
    await expect.element(retryLink()).toBeVisible()
    await userEvent.click(retryLink())
    // The card stays, says it's working and keeps your focus on Retry; a
    // second tap does nothing.
    await expect.element(page.getByRole("status")).toBeVisible()
    expect(focused()?.textContent).toBe("Retry")
    await expect
      .element(page.getByRole("heading", { name: "Jobs didn't load" }))
      .toBeVisible()
    await userEvent.click(page.getByRole("link", { name: /Retry/ }))
    expect(load).toHaveBeenCalledTimes(2)
    finish()
    await expect.element(page.getByText("Every job")).toBeVisible()
    await expect.poll(() => focused()?.textContent).toBe("Jobs")
  })

  test("failed again: the card again, focus on Retry, ready for one more", async () => {
    reporting()
    const load = vi.fn<() => Promise<unknown>>(() =>
      Promise.reject(new Error(SECRET))
    )
    const { open } = await app(load)
    open()
    await expect.element(retryLink()).toBeVisible()
    for (const times of [2, 3]) {
      await userEvent.click(retryLink())
      await expect.poll(() => load.mock.calls.length).toBe(times)
      await expect.poll(() => page.getByRole("status").elements()).toEqual([])
      await expect.poll(() => focused()?.textContent).toBe("Retry")
    }
  })

  test("the failure is said once each time, and never when Retry works", async () => {
    reporting()
    const load = vi
      .fn<() => Promise<unknown>>()
      .mockRejectedValueOnce(new Error(SECRET))
      .mockRejectedValueOnce(new Error(SECRET))
      .mockResolvedValue(1)
    const { open } = await app(load)
    // Every alert that enters the page, as a screen reader hears of it, and
    // every time the card says it's trying.
    const said: string[] = []
    const watcher = new MutationObserver((changes) => {
      for (const { addedNodes } of changes)
        for (const node of addedNodes)
          if (node instanceof Element)
            for (const kind of ["alert", "status"] as const)
              if (
                node.matches(kindOf[kind]) ||
                node.querySelector(kindOf[kind])
              )
                said.push(kind)
    })
    const kindOf = { alert: "[role=alert]", status: "[data-slot=spinner]" }
    watcher.observe(document.body, { childList: true, subtree: true })
    open()
    await expect.element(retryLink()).toBeVisible()
    await frames(4)
    expect(said).toEqual(["alert"])
    await userEvent.click(retryLink())
    await expect.poll(() => load.mock.calls.length).toBe(2)
    await expect.poll(() => said.filter((k) => k === "alert")).toHaveLength(2)
    await expect.poll(() => page.getByRole("status").elements()).toEqual([])
    await frames(4)
    await userEvent.click(retryLink())
    await expect.element(page.getByText("Every job")).toBeVisible()
    expect(said.filter((k) => k === "alert")).toHaveLength(2)
    watcher.disconnect()
  })

  test("leaving for another screen works, and coming back tries again", async () => {
    reporting()
    const load = vi
      .fn<() => Promise<unknown>>()
      .mockRejectedValueOnce(new Error(SECRET))
      .mockResolvedValue(1)
    const { open } = await app(load)
    open()
    await expect.element(retryLink()).toBeVisible()
    await userEvent.click(page.getByRole("link", { name: "Today" }))
    await expect.element(page.getByText("All clear")).toBeVisible()
    open()
    await expect.element(page.getByText("Every job")).toBeVisible()
  })
})

describe("on the way to another, slow screen", () => {
  const leads = () => page.getByRole("link", { name: "Leads" })

  test("Retry doesn't look busy", async () => {
    reporting()
    const { router, open } = await app(() => Promise.reject(new Error(SECRET)))
    open()
    await expect.element(retryLink()).toBeVisible()
    await userEvent.click(leads())
    await expect.poll(() => router.state.isLoading).toBe(true)
    await frames(4)
    expect(page.getByRole("status").elements()).toEqual([])
    await expect.element(retryLink()).toBeVisible()
  })

  test("left while Retry works: still the card of the one that failed", async () => {
    reporting()
    const load = vi
      .fn<() => Promise<unknown>>()
      .mockRejectedValueOnce(new Error(SECRET))
      .mockReturnValue(new Promise(() => {}))
    const { router, open } = await app(load)
    open()
    await expect.element(retryLink()).toBeVisible()
    await userEvent.click(retryLink())
    await expect.element(page.getByRole("status")).toBeVisible()
    await userEvent.click(leads())
    await expect.poll(() => router.state.location.pathname).toBe("/leads")
    await frames(4)
    await expect
      .element(page.getByRole("heading", { name: "Jobs didn't load" }))
      .toBeVisible()
    expect(retryLink().element().getAttribute("href")).toBe("/more/jobs")
    // Focus is on the link you pressed, not pulled back to Retry.
    expect(focused()).toBe(leads().element())
  })

  test("a screen that breaks meanwhile is the one named and reported", async () => {
    const report = reporting()
    const { router } = await app(() => undefined)
    await userEvent.click(leads())
    await expect.poll(() => router.state.location.pathname).toBe("/leads")
    await userEvent.click(page.getByRole("button", { name: "Break" }))
    await expect
      .element(page.getByRole("heading", { name: "Today didn't load" }))
      .toBeVisible()
    expect(report.mock.calls[0]?.[0]).toMatchObject({
      route: "/",
      routeId: "/_app/",
    })
  })
})

test("a frame that fails: the card alone, named after the screen", async () => {
  const report = reporting()
  const { crash, open } = await app(() => undefined)
  crash.frame = true
  open()
  await expect
    .element(page.getByRole("heading", { name: "Jobs didn't load" }))
    .toBeVisible()
  expect(document.querySelector("nav")).toBeNull()
  expect(report.mock.calls[0]?.[0]).toMatchObject({
    route: "/more/jobs",
    routeId: "/_app",
  })
})

test("a reload that isn't Retry's leaves your focus alone", async () => {
  reporting()
  const { router, open } = await app(() => Promise.reject(new Error(SECRET)))
  open()
  await expect.element(retryLink()).toBeVisible()
  const link = page.getByRole("link", { name: "Leads" }).element()
  if (link instanceof HTMLElement) link.focus()
  await router.invalidate()
  await frames(4)
  expect(focused()).toBe(link)
})

describe("a screen that crashes while drawing", () => {
  test("Retry is the browser's own reload: only fresh code can help", async () => {
    reporting()
    const { crash, open } = await app(() => undefined)
    crash.now = true
    open()
    await expect.element(retryLink()).toBeVisible()
    const link = retryLink().element()
    expect(link.getAttribute("href")).toBe("/more/jobs")
    let kept: boolean | undefined
    addEventListener(
      "click",
      (click) => {
        kept = click.defaultPrevented
        click.preventDefault()
      },
      { once: true }
    )
    await userEvent.click(retryLink())
    expect(kept).toBe(false)
  })
})

describe("the card", () => {
  const shown = async () => {
    reporting()
    const { open } = await app(() => Promise.reject(new Error(SECRET)))
    open()
    await expect.element(page.getByText(ID)).toBeVisible()
    return slot(document.body, "card")
  }

  test("Retry is 48px, and one tap selects the whole id", async () => {
    await shown()
    expect(retryLink().element().getBoundingClientRect().height).toBe(48)
    await userEvent.click(page.getByText(ID))
    expect(getSelection()?.toString()).toBe(ID)
  })

  test.each([
    { how: "360px", width: 360, font: "16px" },
    { how: "360px, text at 200%", width: 360, font: "32px" },
    { how: "zoomed to 400%", width: 320, font: "16px" },
  ])("$how: nothing is cut or sticks out", async ({ width, font }) => {
    await page.viewport(width, 740)
    document.documentElement.style.fontSize = font
    const card = await shown()
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width)
    for (const el of card.querySelectorAll<HTMLElement>("h2, p, a, span"))
      expect(el.scrollWidth).toBeLessThanOrEqual(
        Math.max(el.clientWidth, el.offsetWidth)
      )
  })

  test.each(["light", "dark"] as const)(
    "%s: every word reads over the wallpaper",
    async (theme) => {
      const card = await shown()
      await inTheme(theme)
      await wallpaperReady()
      expect(await worstContrast(card)).toBeGreaterThanOrEqual(4.5)
    }
  )

  test("passes axe in both themes", async () => {
    expect(await axeBoth(await shown())).toEqual({ light: [], dark: [] })
  })
})
