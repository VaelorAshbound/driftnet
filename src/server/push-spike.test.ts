import { describe, expect, test, vi } from "vite-plus/test"
import { captureLogs } from "#test/support/logs.ts"
import { API_NOT_FOUND } from "./not-found"
import { OWNER_TOKEN_MIN_LENGTH } from "./owner-token"
import { SPIKE_PAYLOAD, createPushSpike } from "./push-spike"

const TOKEN = "t".repeat(OWNER_TOKEN_MIN_LENGTH)

/** A real subscription shape: a fresh P-256 point and a 16-byte secret. */
async function subscription(
  endpoint = "https://fcm.googleapis.com/fcm/send/x"
) {
  const keys = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"]
  )
  const raw = await crypto.subtle.exportKey("raw", keys.publicKey)
  return {
    endpoint,
    expirationTime: null,
    keys: {
      p256dh: Buffer.from(raw).toString("base64url"),
      auth: Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString(
        "base64url"
      ),
    },
  }
}

/** A VAPID key pair: the raw public point and the private `d`. */
async function vapidPair() {
  const pair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign"]
  )
  const raw = await crypto.subtle.exportKey("raw", pair.publicKey)
  return {
    publicKey: Buffer.from(raw).toString("base64url"),
    privateKey: (await crypto.subtle.exportKey("jwk", pair.privateKey)).d ?? "",
  }
}

const PAIR = await vapidPair()

async function post(
  body: unknown,
  options: {
    token?: string | null
    secret?: string
    vapid?: string | null
    type?: string
  } = {}
) {
  const { token = TOKEN, secret = TOKEN, type = "application/json" } = options
  const vapid = options.vapid === undefined ? PAIR.privateKey : options.vapid
  const headers: Record<string, string> = { "content-type": type }
  if (token !== null) headers["x-push-spike-token"] = token
  return createPushSpike(PAIR.publicKey).request(
    "/",
    {
      method: "POST",
      headers,
      body: typeof body === "string" ? body : JSON.stringify(body),
    },
    { PUSH_SPIKE_TOKEN: secret, VAPID_PRIVATE_KEY: vapid ?? undefined }
  )
}

const pushAnswers = (status: number) =>
  vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response(null, { status }))

describe("POST /api/spike/push", () => {
  test("sends the fixed test message to the given subscription", async () => {
    const logs = captureLogs()
    const fetchSpy = pushAnswers(201)
    const sub = await subscription()
    const res = await post({ subscription: sub })
    expect(res.status).toBe(200)
    expect(res.headers.get("cache-control")).toBe("no-store")
    expect(await res.json()).toEqual({ status: "sent", pushStatus: 201 })
    const sent = fetchSpy.mock.calls[0]?.[0] as Request
    expect(sent.url).toBe(sub.endpoint)
    expect(sent.headers.get("ttl")).toBe("600")
    expect(sent.headers.get("urgency")).toBe("high")
    expect(sent.headers.get("authorization")).toMatch(/^vapid t=.+, k=B/)
    logs.expectLogged("foundation.push.sent", { pushStatus: 201 })
  })

  test("the message is an in-app deep link with no personal data", () => {
    expect(SPIKE_PAYLOAD.url).toMatch(/^\/[^/]/)
    expect(SPIKE_PAYLOAD.title.length).toBeLessThanOrEqual(60)
    expect(SPIKE_PAYLOAD.body.length).toBeLessThanOrEqual(140)
  })

  test("an expired subscription is a 200 with status expired", async () => {
    pushAnswers(410)
    const res = await post({ subscription: await subscription() })
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ status: "expired", pushStatus: 410 })
  })

  test("a push service refusal is a 502 UPSTREAM_FAILED", async () => {
    pushAnswers(403)
    const res = await post({ subscription: await subscription() })
    expect(res.status).toBe(502)
    expect(await res.json()).toEqual({
      error: {
        code: "UPSTREAM_FAILED",
        message: "The push service answered 403.",
      },
    })
  })

  test.each([
    ["no token", { token: null }, "mismatch"],
    [
      "a wrong token",
      { token: "x".repeat(OWNER_TOKEN_MIN_LENGTH) },
      "mismatch",
    ],
    ["no secret configured", { secret: "" }, "no-secret"],
    ["a weak secret", { secret: "short", token: "short" }, "weak-secret"],
  ])("%s gets the API's 404 and sends nothing", async (_, options, reason) => {
    const logs = captureLogs()
    const fetchSpy = vi.spyOn(globalThis, "fetch")
    const res = await post({ subscription: await subscription() }, options)
    expect(res.status).toBe(404)
    expect(await res.json()).toEqual(API_NOT_FOUND)
    expect(fetchSpy).not.toHaveBeenCalled()
    logs.expectLogged("foundation.push-spike.denied", { level: "warn", reason })
  })

  test("a stranger gets the 404 even with a bad body", async () => {
    const res = await post("not json", { token: null, type: "text/plain" })
    expect(res.status).toBe(404)
  })

  test("refuses a body that isn't JSON", async () => {
    const res = await post("x", { type: "text/plain" })
    expect(res.status).toBe(415)
  })

  test("refuses a body over 4 kB", async () => {
    const res = await post({ padding: "x".repeat(5000) })
    expect(res.status).toBe(413)
  })

  test.each([
    ["no subscription", {}],
    ["broken JSON", "{"],
    [
      "an endpoint off the push services",
      { subscription: { endpoint: "https://example.com/x" } },
    ],
    ["a short p256dh", { p256dh: "AAAA" }],
    ["an auth that isn't base64url", { auth: "!".repeat(22) }],
  ])("refuses %s with 422 and sends nothing", async (_, change) => {
    const fetchSpy = vi.spyOn(globalThis, "fetch")
    const sub = await subscription()
    const body =
      typeof change === "string"
        ? change
        : "subscription" in change
          ? { subscription: { ...sub, ...change.subscription } }
          : Object.keys(change).length === 0
            ? {}
            : { subscription: { ...sub, keys: { ...sub.keys, ...change } } }
    const res = await post(body)
    expect(res.status).toBe(422)
    expect(await res.json()).toEqual({
      error: expect.objectContaining({ code: "VALIDATION_FAILED" }),
    })
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  test("a private key that doesn't match the public key fails, sending nothing", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch")
    const other = await vapidPair()
    const res = await post(
      { subscription: await subscription() },
      { vapid: other.privateKey }
    )
    expect(res.status).toBe(500)
    expect(fetchSpy).not.toHaveBeenCalled()
  })

  test("without VAPID_PRIVATE_KEY it fails as a bug, sending nothing", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch")
    const res = await post(
      { subscription: await subscription() },
      { vapid: null }
    )
    expect(res.status).toBe(500)
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})
