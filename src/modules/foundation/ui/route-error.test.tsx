import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from "@tanstack/react-router"
import { renderToString } from "react-dom/server"
import { describe, expect, test, vi } from "vite-plus/test"
import { getRouter } from "#/router"
import { pageTitle } from "./not-found.tsx"
import { RouteError } from "./route-error.tsx"
import { keepFocus, retry } from "./retry.ts"

// DN-6 review: the router's built-in error page styles itself with style=""
// attributes, which the strict CSP blocks. Ours uses classes only and never
// shows the error's text (it can hold internals; the report has it).
async function renderLoaderCrash(path = "/boom"): Promise<string> {
  const root = createRootRoute({ component: Outlet })
  const boom = createRoute({
    getParentRoute: () => root,
    path,
    loader: () => {
      throw new Error("password=hunter2 at src/db.ts:12")
    },
  })
  const router = createRouter({
    routeTree: root.addChildren([boom]),
    history: createMemoryHistory({ initialEntries: [`${path}?tab=2`] }),
    defaultErrorComponent: RouteError,
    isServer: true,
  })
  await router.load()
  return renderToString(<RouterProvider router={router} />)
}

describe("RouteError", () => {
  test("a loader crash renders it, with no style attribute", async () => {
    const html = await renderLoaderCrash()
    expect(html).toContain('role="alert"')
    expect(html).toContain("Something went wrong")
    expect(html).not.toMatch(/\sstyle="/)
  })

  test("it never shows the error's own text", async () => {
    const html = await renderLoaderCrash()
    expect(html).not.toContain("hunter2")
    expect(html).not.toContain("src/db.ts")
  })

  test("it links to a fresh load of the same page", async () => {
    const html = await renderLoaderCrash()
    expect(html).toMatch(/<a [^>]*href="\/boom\?tab=2"[^>]*>.*Retry<\/a>/)
  })

  test.each([
    ["/leads", "Leads", "Leads didn't load"],
    ["/more/jobs", "Jobs", "Jobs didn't load"],
    ["/more", "More", "More didn't load"],
    ["/boom", "Something went wrong", "This page didn't load"],
  ])("%s: the screen says which one failed", async (path, name, title) => {
    const html = await renderLoaderCrash(path)
    // One main, which the skip link and focus can reach, and one h1.
    expect(html.match(/<main\b[^>]*>/g)).toEqual([
      expect.stringContaining('id="main" tabindex="-1"'),
    ])
    expect(html.match(/<h1\b.*?<\/h1>/g)).toEqual([
      expect.stringMatching(new RegExp(`>${name}</h1>$`)),
    ])
    expect(html.replaceAll("&#x27;", "'")).toContain(`<h2>${title}</h2>`)
  })

  test("the page's title says so too, over the app's name", () => {
    expect(pageTitle([{ status: "success" }, { status: "error" }])).toBe(
      "Something went wrong · Driftnet"
    )
  })

  test("a page under More keeps its way back", async () => {
    expect(await renderLoaderCrash("/more/jobs")).toMatch(
      /aria-label="Back to More"/
    )
    expect(await renderLoaderCrash("/more")).toMatch(
      /aria-label="Back to Today"/
    )
    expect(await renderLoaderCrash("/leads")).not.toContain("Back to")
  })

  test("the app's router uses it for every route", () => {
    expect(getRouter().options.defaultErrorComponent).toBe(RouteError)
  })
})

describe("retry", () => {
  const PLAIN = {
    altKey: false,
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
  }
  /** A tap on Retry; `found` are the elements on the page after it. */
  async function tap(
    found: string[],
    { keys = {}, focus = "body", busy = false, inPlace = true } = {}
  ) {
    const steps: string[] = []
    const body = {}
    const onClick = retry({
      router: { invalidate: async () => void steps.push("load again") },
      busy,
      inPlace,
    })
    await onClick(
      { ...PLAIN, ...keys, preventDefault: () => steps.push("no reload") },
      {
        body,
        activeElement: focus === "body" ? body : {},
        querySelector: (selector) =>
          found.includes(selector)
            ? { focus: () => steps.push(`focus ${selector}`) }
            : null,
      }
    )
    return steps
  }

  test("runs the loader again, then focus goes to the screen", async () => {
    expect(await tap(["main"])).toEqual([
      "no reload",
      "load again",
      "focus main",
    ])
    expect(await tap(["main", "[data-screen-name]"])).toContain(
      "focus [data-screen-name]"
    )
  })

  test("failed again: focus is back on Retry", async () => {
    expect(await tap(["main", "[data-retry]"])).toContain("focus [data-retry]")
  })

  test("focus you moved meanwhile stays", async () => {
    expect(await tap(["main"], { focus: "a link" })).toEqual([
      "no reload",
      "load again",
    ])
  })

  test("while it's at it, another tap does nothing", async () => {
    expect(await tap(["main"], { busy: true })).toEqual(["no reload"])
  })

  test("a crash while drawing needs fresh code: the link reloads", async () => {
    expect(await tap(["main"], { inPlace: false })).toEqual([])
  })

  test("the new card's Retry takes over lost focus only, and scrolls nothing", () => {
    const focus = vi.fn<(options?: FocusOptions) => void>()
    const body = {}
    const lost = { body, activeElement: body }
    keepFocus({ focus }, { body, activeElement: "a link" })
    keepFocus(null, lost)
    expect(focus).not.toHaveBeenCalled()
    keepFocus({ focus }, lost)
    expect(focus).toHaveBeenCalledExactlyOnceWith({ preventScroll: true })
  })

  test("with a key held it stays the browser's own link", async () => {
    expect(await tap(["main"], { keys: { ctrlKey: true } })).toEqual([])
  })
})
