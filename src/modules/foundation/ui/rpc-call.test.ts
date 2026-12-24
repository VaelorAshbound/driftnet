import { afterEach, beforeEach, expect, test, vi } from "vite-plus/test"
import { callApi } from "./rpc-call.ts"

// DN-19: what a screen makes of our own API's answers.
const server = vi.fn<(request: Request) => Promise<Response>>()
beforeEach(() => {
  server.mockReset()
  vi.stubGlobal("fetch", server)
  vi.stubGlobal("window", { location: { origin: "https://app.example.test" } })
})
afterEach(() => vi.unstubAllGlobals())

const no = (status: number, code: string, data?: object) =>
  Response.json(
    { json: { defined: true, code, status, message: "No.", data } },
    { status }
  )
const ask = () => callApi((api) => api.account.cancelEmailChange())

test("an answer, from the address the page has", async () => {
  server.mockResolvedValueOnce(Response.json({ json: { cancelled: true } }))
  expect(await ask()).toEqual({ kind: "done", value: { cancelled: true } })
  expect(server.mock.calls[0]?.[0].url).toBe(
    "https://app.example.test/api/rpc/foundation/account/cancelEmailChange"
  )
})

test.each([
  [no(401, "UNAUTHORIZED"), { kind: "signed-out" }],
  [no(403, "SESSION_NOT_FRESH"), { kind: "not-fresh" }],
  [
    no(429, "RATE_LIMITED", { retryAfterSeconds: 90 }),
    { kind: "limited", seconds: 90 },
  ],
  [no(429, "RATE_LIMITED"), { kind: "limited", seconds: 60 }],
  [no(502, "UPSTREAM_FAILED"), { kind: "failed" }],
  [new Response("<h1>Bad gateway</h1>", { status: 502 }), { kind: "failed" }],
])("a no, case %#", async (answer, meaning) => {
  server.mockResolvedValueOnce(answer)
  expect(await ask()).toEqual(meaning)
})

test("no connection", async () => {
  server.mockRejectedValueOnce(new TypeError("Failed to fetch"))
  expect(await ask()).toEqual({ kind: "failed" })
})
