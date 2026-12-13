import { describe, expect, test } from "vite-plus/test"
import { NO_CONTENT_CSP, SW_CSP } from "../src/lib/csp.ts"
import { SECURITY_HEADERS } from "../src/server/security-headers.ts"
import { workerCheck, type Fetch } from "./live-check.ts"

// DN-10: pnpm live-check asks for /sw.js too (ADR 0002).
const ORIGIN = new URL("https://app.runtimedrift.dev")
const APP_WORKER =
  'new S({precacheEntries:[{"url":"/assets/main-AbC123.js","revision":null}]})'
const KILL_WORKER =
  "self.addEventListener(`install`,e=>{});self.registration.unregister()"

function served(
  body: string,
  change: (headers: Record<string, string>) => void = () => undefined
): { fetch: Fetch; urls: string[] } {
  const urls: string[] = []
  const headers: Record<string, string> = {
    ...SECURITY_HEADERS,
    "content-security-policy": SW_CSP,
    "cache-control": "public, max-age=0, must-revalidate",
  }
  change(headers)
  return {
    urls,
    fetch: (url, init) => {
      urls.push(url)
      expect(init?.redirect).toBe("manual")
      expect(init?.signal).toBeInstanceOf(AbortSignal)
      return Promise.resolve(new Response(body, { headers }))
    },
  }
}

describe("workerCheck", () => {
  test("the app's worker with its own policy passes", async () => {
    const { fetch, urls } = served(APP_WORKER)
    expect(await workerCheck(fetch, ORIGIN)).toEqual({
      name: "GET /sw.js",
      ok: true,
    })
    expect(urls).toEqual(["https://app.runtimedrift.dev/sw.js"])
  })

  test("the emergency worker left in place fails", async () => {
    const { fetch } = served(KILL_WORKER)
    expect(await workerCheck(fetch, ORIGIN)).toEqual({
      name: "GET /sw.js",
      ok: false,
      detail:
        "no precache list: the emergency worker? (DRIFTNET_SW_KILL, ADR 0002)",
    })
  })

  test("the allow-nothing policy fails: the worker couldn't precache", async () => {
    const { fetch } = served(APP_WORKER, (h) => {
      h["content-security-policy"] = NO_CONTENT_CSP
    })
    expect((await workerCheck(fetch, ORIGIN)).detail).toBe(
      "Content-Security-Policy wrong"
    )
  })

  test("a long cache fails: phones would miss updates", async () => {
    const { fetch } = served(APP_WORKER, (h) => {
      h["cache-control"] = "public, max-age=600"
    })
    expect((await workerCheck(fetch, ORIGIN)).detail).toBe(
      "Cache-Control is public, max-age=600"
    )
  })

  test("a missing security header fails", async () => {
    const { fetch } = served(APP_WORKER, (h) => {
      delete h["X-Frame-Options"]
    })
    expect((await workerCheck(fetch, ORIGIN)).detail).toBe(
      "X-Frame-Options missing or wrong"
    )
  })

  test("a failed request fails, with the reason", async () => {
    const fetch: Fetch = () => Promise.reject(new Error("offline"))
    expect(await workerCheck(fetch, ORIGIN)).toEqual({
      name: "GET /sw.js",
      ok: false,
      detail: "request failed: offline",
    })
    const odd: Fetch = () => Promise.reject("odd")
    expect((await workerCheck(odd, ORIGIN)).detail).toBe("request failed: odd")
  })
})
