import { describe, expect, test } from "vite-plus/test"
import { problemsAt } from "./emergency-check.ts"

const CLEARS = '"cache", "storage"'

/** An app: the paths that clear, and what its worker's file is. */
const app =
  (clears: string[], worker = "the app's", status = 200) =>
  async (url: string, init: RequestInit) => {
    const { pathname } = new URL(url)
    // A page that sends you on is asked itself, not the one after it.
    const isFollowed = init.redirect !== "manual"
    return new Response(
      { "/sw.js": worker, "/sw-kill.js": "kill" }[pathname] ?? "",
      {
        status,
        headers:
          clears.includes(pathname) && !isFollowed
            ? { "clear-site-data": CLEARS }
            : {},
      }
    )
  }

const check = (isEmergency: boolean, fetchFn: ReturnType<typeof app>) =>
  problemsAt("http://localhost:1", isEmergency, fetchFn)

describe("emergency-check", () => {
  test("an emergency build: pages clear, the worker is the kill worker", async () => {
    expect(await check(true, app(["/", "/sign-in"], "kill"))).toEqual([])
    expect(await check(true, app([]))).toEqual([
      `/: Clear-Site-Data is null, not ${CLEARS}`,
      `/sign-in: Clear-Site-Data is null, not ${CLEARS}`,
      "/sw.js is not the emergency worker",
    ])
    const all = ["/", "/sign-in", "/api/health"]
    expect(await check(true, app(all, "kill"))).toEqual([
      `/api/health: Clear-Site-Data is ${CLEARS}, not null`,
    ])
  })

  test("a normal build: neither", async () => {
    expect(await check(false, app([]))).toEqual([])
    expect(await check(false, app(["/sw.js"], "kill"))).toEqual([
      `/sw.js: Clear-Site-Data is ${CLEARS}, not null`,
      "/sw.js is the emergency worker",
    ])
  })

  test("an app that doesn't work isn't ok", async () => {
    expect(await check(false, app([], "the app's", 404))).toEqual([
      "/: answers 404",
      "/sign-in: answers 404",
      "/api/health: answers 404",
      "/sw.js: answers 404",
      "/sw-kill.js: answers 404",
    ])
  })
})
