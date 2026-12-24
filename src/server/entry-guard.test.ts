import { describe, expect, test, vi } from "vite-plus/test"
import { handleRequest } from "./entry"
import { SECURITY_HEADERS } from "./security-headers"

// ADR 0008. What counts as signed in: test/session.test.ts.
const ORIGIN = "https://app.example.test"
const api = () => Response.json({ status: "ok" })
const page = () => new Response("<!doctype html><title>Driftnet</title>")

describe("pages are for who is signed in", () => {
  const visit = async (path: string, method = "GET") => {
    const start = vi.fn<() => Response>(page)
    const response = await handleRequest(
      new Request(`${ORIGIN}${path}`, { method }),
      {
        api,
        start,
        signedIn: async () => false,
      }
    )
    return { response, start }
  }

  test.each([
    ["/", "/sign-in?next=%2F"],
    ["/leads?tab=new", "/sign-in?next=%2Fleads%3Ftab%3Dnew"],
    // Not even whether a page exists.
    ["/no-such-page", "/sign-in?next=%2Fno-such-page"],
    ["/sign-in/x", "/sign-in?next=%2Fsign-in%2Fx"],
    ["/sign-inn", "/sign-in?next=%2Fsign-inn"],
    ["/_serverFn/abc", "/sign-in?next=%2F_serverFn%2Fabc"],
  ])("a visitor who opens %s has to sign in", async (path, to) => {
    const { response, start } = await visit(path)
    expect(response.status).toBe(303)
    expect(response.headers.get("location")).toBe(to)
    expect(start).not.toHaveBeenCalled()
    expect(Object.fromEntries(response.headers)).toMatchObject(
      Object.fromEntries(new Headers(SECURITY_HEADERS))
    )
    expect(response.headers.get("cache-control")).toBe("no-store")
    expect(response.headers.get("x-request-id")).toMatch(/^[0-9a-f-]{36}$/)
  })

  test.each(["/sign-in", "/reset-password", "/confirm-email"])(
    "%s is for anyone",
    async (path) => {
      const { response, start } = await visit(path)
      expect(response.status).toBe(200)
      expect(start).toHaveBeenCalledOnce()
    }
  )

  test.each(["POST", "PUT", "DELETE", "OPTIONS"])(
    "%s is no way around it, and nothing to come back to",
    async (method) => {
      const { response, start } = await visit("/leads", method)
      expect(response.status).toBe(303)
      expect(response.headers.get("location")).toBe("/sign-in")
      expect(start).not.toHaveBeenCalled()
    }
  )

  // The service worker would keep the sign-in page under a script's address.
  test.each([
    ["script", "cors"],
    ["image", "no-cors"],
    ["empty", "same-origin"],
  ])(
    "a file that isn't there is no page to sign in for (%s)",
    async (destination, mode) => {
      const start = vi.fn<() => Response>(page)
      const response = await handleRequest(
        new Request(`${ORIGIN}/assets/gone-abc123.js`, {
          headers: { "sec-fetch-dest": destination, "sec-fetch-mode": mode },
        }),
        { api, start, signedIn: async () => false }
      )
      expect(response.status).toBe(401)
      expect(await response.text()).toBe("")
      expect(response.headers.get("cache-control")).toBe("no-store")
      expect(start).not.toHaveBeenCalled()
    }
  )

  test.each([
    ["a browser", { "sec-fetch-dest": "document" }, "navigate"],
    [
      "a service worker, for a browser",
      { "sec-fetch-dest": "empty" },
      "navigate",
    ],
    // It names a mode of its own, and no destination.
    ["Node's fetch (pnpm live-check)", {}, "cors"],
  ])("%s that opens a page gets the way to sign in", async (_, more, mode) => {
    const response = await handleRequest(
      new Request(`${ORIGIN}/leads`, {
        headers: { ...more, "sec-fetch-mode": mode },
      }),
      { api, start: page, signedIn: async () => false }
    )
    expect(response.status).toBe(303)
  })

  test("the sign-in page and the API are open: they decide themselves", async () => {
    const { response, start } = await visit("/sign-in?next=%2Fleads")
    expect(await response.text()).toContain("<title>Driftnet</title>")
    expect(start).toHaveBeenCalledOnce()
    expect((await visit("/api/health")).response.status).toBe(200)
  })

  test("when nobody can tell who it is, no page either", async () => {
    const start = vi.fn<() => Response>(page)
    const response = await handleRequest(new Request(`${ORIGIN}/`), {
      api,
      start,
      signedIn: async () => {
        throw new Error("no crypto")
      },
    })
    expect(response.status).toBe(500)
    expect(start).not.toHaveBeenCalled()
  })
})
