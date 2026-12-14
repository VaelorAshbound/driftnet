import { describe, expect, test, vi } from "vite-plus/test"
import type { Fetch } from "./live-check.ts"
import { DEFAULT_SUBSCRIPTION, parseArgs, pushSpike } from "./push-spike.ts"

const PROD = new URL("https://app.runtimedrift.dev")
const TOKEN = "t".repeat(32)
const SUB = JSON.stringify({
  endpoint: "https://fcm.googleapis.com/fcm/send/secret-part",
})

const answering = (status: number, body: unknown) =>
  vi.fn<Fetch>(async () => Response.json(body, { status }))

describe("pushSpike", () => {
  test("posts the subscription with the token header to production", async () => {
    const send = answering(200, { status: "sent", pushStatus: 201 })
    const result = await pushSpike(send, PROD, TOKEN, SUB)
    expect(result).toEqual({
      code: 0,
      lines: ['HTTP 200: {"status":"sent","pushStatus":201}'],
    })
    const [url, init = {}] = send.mock.calls[0] ?? []
    expect(url).toBe("https://app.runtimedrift.dev/api/spike/push")
    expect(init.method).toBe("POST")
    expect(init.headers).toEqual({
      "content-type": "application/json",
      "x-push-spike-token": TOKEN,
    })
    expect(JSON.parse(init.body as string)).toEqual({
      subscription: JSON.parse(SUB),
    })
  })

  test("never follows a redirect: the token stays with the first host", async () => {
    const send = vi.fn<Fetch>(
      async () =>
        new Response(null, {
          status: 301,
          headers: { location: "https://elsewhere.example/" },
        })
    )
    const result = await pushSpike(send, PROD, TOKEN, SUB)
    expect(send.mock.calls[0]?.[1]?.redirect).toBe("manual")
    expect(send).toHaveBeenCalledTimes(1)
    expect(result.code).toBe(1)
  })

  test("never prints the token or the endpoint", async () => {
    const send = answering(502, {
      error: {
        code: "UPSTREAM_FAILED",
        message: "The push service answered 403.",
      },
    })
    const { code, lines } = await pushSpike(send, PROD, TOKEN, SUB)
    expect(code).toBe(1)
    expect(lines.join("\n")).not.toContain(TOKEN)
    expect(lines.join("\n")).not.toContain("secret-part")
  })

  test("a 404 hints at the token", async () => {
    const { code, lines } = await pushSpike(
      answering(404, {}),
      PROD,
      TOKEN,
      SUB
    )
    expect(code).toBe(1)
    expect(lines[1]).toContain("PUSH_SPIKE_TOKEN")
  })

  test.each([
    "https://app.runtimedrift.dev.evil.com",
    "http://app.runtimedrift.dev",
    "https://app.runtimedrift.dev:8443",
  ])("refuses to send the token to %s", async (origin) => {
    const send = vi.fn<Fetch>()
    const result = await pushSpike(send, new URL(origin), TOKEN, SUB)
    expect(result.code).toBe(2)
    expect(send).not.toHaveBeenCalled()
  })

  test("sends to this machine for local testing", async () => {
    const send = answering(200, {})
    await pushSpike(send, new URL("http://localhost:3500"), TOKEN, SUB)
    expect(send.mock.calls[0]?.[0]).toBe("http://localhost:3500/api/spike/push")
  })

  test("needs a token and a JSON subscription", async () => {
    const send = vi.fn<Fetch>()
    expect((await pushSpike(send, PROD, undefined, SUB)).lines).toEqual([
      "PUSH_SPIKE_TOKEN not set",
    ])
    expect((await pushSpike(send, PROD, TOKEN, "{")).lines).toEqual([
      "the subscription file is not JSON",
    ])
    expect(send).not.toHaveBeenCalled()
  })

  test("a network failure prints only the error's name", async () => {
    const send = vi.fn<Fetch>(async () => {
      throw new TypeError(`fetch failed for ${TOKEN}`)
    })
    const { code, lines } = await pushSpike(send, PROD, TOKEN, SUB)
    expect(code).toBe(1)
    expect(lines).toEqual(["request failed: TypeError"])
  })

  test("a body that isn't JSON prints null", async () => {
    const send = vi.fn<Fetch>(async () => new Response("oops", { status: 500 }))
    const { lines } = await pushSpike(send, PROD, TOKEN, SUB)
    expect(lines[0]).toBe("HTTP 500: null")
  })
})

describe("parseArgs", () => {
  test("defaults to production and the private subscription file", () => {
    expect(parseArgs([])).toEqual({
      origin: PROD,
      subscription: DEFAULT_SUBSCRIPTION,
    })
    expect(parseArgs(["--"])).toEqual({
      origin: PROD,
      subscription: DEFAULT_SUBSCRIPTION,
    })
  })

  test("takes --origin and --subscription", () => {
    expect(
      parseArgs([
        "--origin",
        "http://localhost:3500",
        "--subscription",
        "s.json",
      ])
    ).toEqual({
      origin: new URL("http://localhost:3500"),
      subscription: "s.json",
    })
  })

  test.each([[["--origin"]], [["--bogus", "x"]], [["--origin", "not a url"]]])(
    "refuses %j",
    (args) => {
      expect(parseArgs(args)).toBeNull()
    }
  )
})
