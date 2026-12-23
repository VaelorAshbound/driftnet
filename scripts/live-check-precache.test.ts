import { describe, expect, test } from "vite-plus/test"
import { type Fetch, precacheCheck } from "./live-check.ts"

// DN-32: pnpm live-check fetches every URL in production's precache list.
// One URL the host doesn't serve fails every phone's update (ADR 0002).
const ORIGIN = new URL("https://app.runtimedrift.dev")
const WORKER =
  'new S({precacheEntries:[{"url":"/assets/main-AbC.js","revision":null},{"url":"/icons/icon-192.png","revision":"0a1b"}]})'

/** Serves /sw.js and answers each other path with its status (200 if
 * unlisted), recording every request. */
function site(statuses: Record<string, number> = {}, worker = WORKER) {
  const urls: string[] = []
  const fetch: Fetch = (url, init) => {
    urls.push(url)
    expect(init?.redirect).toBe("manual")
    expect(init?.signal).toBeInstanceOf(AbortSignal)
    const path = new URL(url).pathname
    if (path === "/sw.js") return Promise.resolve(new Response(worker))
    return Promise.resolve(
      new Response(null, { status: statuses[path] ?? 200 })
    )
  }
  return { fetch, urls }
}

describe("precacheCheck", () => {
  test("releases every file it fetches, so no connection stays open", async () => {
    const answered: Response[] = []
    const fetch: Fetch = (url) => {
      const res =
        new URL(url).pathname === "/sw.js"
          ? new Response(WORKER)
          : new Response("file bytes", { status: 200 })
      answered.push(res)
      return Promise.resolve(res)
    }
    expect((await precacheCheck(fetch, ORIGIN)).ok).toBe(true)
    expect(answered).toHaveLength(3)
    expect(answered.map((res) => res.bodyUsed)).toEqual([true, true, true])
  })

  test("every URL in the list is served: pass", async () => {
    const { fetch, urls } = site()
    expect(await precacheCheck(fetch, ORIGIN)).toEqual({
      name: "GET every precache URL (2)",
      ok: true,
    })
    expect(urls.sort()).toEqual([
      "https://app.runtimedrift.dev/assets/main-AbC.js",
      "https://app.runtimedrift.dev/icons/icon-192.png",
      "https://app.runtimedrift.dev/sw.js",
    ])
  })

  test("four at a time: a weak connection drops dozens at once", async () => {
    let now = 0
    let most = 0
    const urls = Array.from({ length: 10 }, (_, i) => `"url":"/assets/${i}.js"`)
    const slow: Fetch = async (url) => {
      if (url.endsWith("/sw.js")) return new Response(urls.join())
      now += 1
      most = Math.max(most, now)
      await new Promise((resolve) => setTimeout(resolve, 1))
      now -= 1
      return new Response("")
    }
    expect(await precacheCheck(slow, ORIGIN)).toEqual({
      name: "GET every precache URL (10)",
      ok: true,
    })
    expect(most).toBe(4)
  })

  test("one URL not served fails, naming it and its status", async () => {
    const { fetch } = site({ "/icons/icon-192.png": 404 })
    expect(await precacheCheck(fetch, ORIGIN)).toEqual({
      name: "GET every precache URL (2)",
      ok: false,
      detail: "/icons/icon-192.png 404",
    })
  })

  test("a redirect fails too: the worker's install would", async () => {
    const { fetch } = site({ "/assets/main-AbC.js": 301 })
    expect((await precacheCheck(fetch, ORIGIN)).detail).toBe(
      "/assets/main-AbC.js 301"
    )
  })

  test("no list (the emergency worker) fails", async () => {
    const { fetch } = site({}, "self.registration.unregister()")
    expect(await precacheCheck(fetch, ORIGIN)).toEqual({
      name: "GET every precache URL",
      ok: false,
      detail: "no precache list in /sw.js",
    })
  })

  test("only paths on this origin are fetched", async () => {
    // The list comes from the live site: a URL elsewhere is a finding, not
    // a request this script makes.
    const odd =
      'P=[{"url":"https://evil.example/x.js"},{"url":"//evil.example/y.js"},{"url":"/assets/a.js"}]'
    const { fetch, urls } = site({}, odd)
    expect(await precacheCheck(fetch, ORIGIN)).toEqual({
      name: "GET every precache URL (3)",
      ok: false,
      detail:
        "https://evil.example/x.js not a path here; //evil.example/y.js not a path here",
    })
    expect(urls.sort()).toEqual([
      "https://app.runtimedrift.dev/assets/a.js",
      "https://app.runtimedrift.dev/sw.js",
    ])
  })

  test("a failed request fails, with the reason", async () => {
    const offline: Fetch = () => Promise.reject(new Error("offline"))
    expect(await precacheCheck(offline, ORIGIN)).toEqual({
      name: "GET every precache URL",
      ok: false,
      detail: "request failed: offline",
    })
    const odd: Fetch = () => Promise.reject("odd")
    expect((await precacheCheck(odd, ORIGIN)).detail).toBe(
      "request failed: odd"
    )
  })
})
