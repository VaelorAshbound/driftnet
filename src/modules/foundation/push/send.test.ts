import { describe, expect, test, vi } from "vite-plus/test"
import { captureLogs } from "#test/support/logs.ts"
import {
  isPushEndpoint,
  sendPush,
  type PushSubscriptionJson,
  type SendOptions,
} from "./send.ts"

// The phone side of RFC 8291, written here from the RFC and independent of
// the library: if this decrypts what sendPush posted, so can Chrome.

type Bytes = Uint8Array<ArrayBuffer>

const b64url = (bytes: ArrayBuffer | Uint8Array) =>
  Buffer.from(
    bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)
  ).toString("base64url")
const fromB64url = (text: string): Bytes =>
  new Uint8Array(Buffer.from(text, "base64url"))
const utf8 = (text: string): Bytes => new TextEncoder().encode(text)
const concat = (...parts: Uint8Array[]): Bytes => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let at = 0
  for (const part of parts) {
    out.set(part, at)
    at += part.length
  }
  return out
}

async function hkdf(
  salt: Bytes,
  ikm: Bytes,
  info: Bytes,
  bits: number
): Promise<Bytes> {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, [
    "deriveBits",
  ])
  return new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "HKDF", hash: "SHA-256", salt, info },
      key,
      bits
    )
  )
}

/** A browser's subscription: its ECDH key pair and auth secret. */
async function browser() {
  const keys = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"]
  )
  const publicRaw = new Uint8Array(
    await crypto.subtle.exportKey("raw", keys.publicKey)
  )
  const auth = crypto.getRandomValues(new Uint8Array(16))
  const subscription: PushSubscriptionJson = {
    endpoint: "https://fcm.googleapis.com/fcm/send/abc:def",
    expirationTime: null,
    keys: { p256dh: b64url(publicRaw), auth: b64url(auth) },
  }
  /** RFC 8291 §3.4 and RFC 8188 §2: the plaintext of one pushed body. */
  async function decrypt(body: Uint8Array): Promise<string> {
    const salt = body.slice(0, 16)
    const idLength = body[20] ?? 0
    const senderRaw = body.slice(21, 21 + idLength)
    const sender = await crypto.subtle.importKey(
      "raw",
      senderRaw,
      { name: "ECDH", namedCurve: "P-256" },
      false,
      []
    )
    const shared = new Uint8Array(
      await crypto.subtle.deriveBits(
        { name: "ECDH", public: sender },
        keys.privateKey,
        256
      )
    )
    const keyInfo = concat(utf8("WebPush: info\0"), publicRaw, senderRaw)
    const ikm = await hkdf(auth, shared, keyInfo, 256)
    const cek = await hkdf(
      salt,
      ikm,
      utf8("Content-Encoding: aes128gcm\0"),
      128
    )
    const nonce = await hkdf(salt, ikm, utf8("Content-Encoding: nonce\0"), 96)
    const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, [
      "decrypt",
    ])
    const padded = new Uint8Array(
      await crypto.subtle.decrypt(
        { name: "AES-GCM", iv: nonce },
        key,
        body.slice(21 + idLength)
      )
    )
    // The last record ends with 0x02, then zero padding.
    return new TextDecoder().decode(padded.slice(0, padded.lastIndexOf(2)))
  }
  return { subscription, decrypt }
}

/** A VAPID key pair in the shapes sendPush takes, plus a verifier. */
async function vapidPair() {
  const pair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"]
  )
  const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey)
  const publicRaw = await crypto.subtle.exportKey("raw", pair.publicKey)
  return {
    vapid: {
      subject: "https://app.runtimedrift.dev",
      publicKey: b64url(publicRaw),
      privateKey: jwk.d ?? "",
    },
    verify: (signature: Bytes, data: Bytes) =>
      crypto.subtle.verify(
        { name: "ECDSA", hash: "SHA-256" },
        pair.publicKey,
        signature,
        data
      ),
  }
}

const payload = {
  title: "Driftnet",
  body: "Test push.",
  url: "/spike/push",
} as const

/** Sends with fetch stubbed to answer `status`; returns what was posted. */
async function send(status: number, options: SendOptions = { ttl: 3600 }) {
  const { subscription, decrypt } = await browser()
  const { vapid, verify } = await vapidPair()
  const fetchSpy = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response(null, { status }))
  const outcome = await sendPush(subscription, payload, vapid, options)
  const request = fetchSpy.mock.calls[0]?.[0] as Request
  const body = new Uint8Array(await request.arrayBuffer())
  return { outcome, request, body, decrypt, verify, vapid, subscription }
}

describe("sendPush", () => {
  test("posts an aes128gcm body the browser can decrypt", async () => {
    const { request, body, decrypt, subscription } = await send(201)
    expect(request.method).toBe("POST")
    expect(request.url).toBe(subscription.endpoint)
    expect(request.headers.get("content-encoding")).toBe("aes128gcm")
    expect(request.headers.get("content-type")).toBe("application/octet-stream")
    expect(JSON.parse(await decrypt(body))).toEqual(payload)
  })

  test("pads every body to the same size, whatever the payload", async () => {
    const short = await send(201)
    vi.restoreAllMocks()
    const { subscription, decrypt } = await browser()
    const { vapid } = await vapidPair()
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(null, { status: 201 }))
    const long = { ...payload, body: "x".repeat(140) }
    await sendPush(subscription, long, vapid, { ttl: 3600 })
    const request = fetchSpy.mock.calls[0]?.[0] as Request
    const body = new Uint8Array(await request.arrayBuffer())
    expect(body.length).toBe(short.body.length)
    expect(JSON.parse(await decrypt(body))).toEqual(long)
  })

  test("signs a VAPID JWT for the push service with our subject", async () => {
    const before = Math.floor(Date.now() / 1000)
    const { request, verify, vapid } = await send(201)
    const auth = request.headers.get("authorization") ?? ""
    const match = /^vapid t=([^,]+), k=(.+)$/.exec(auth)
    expect(match?.[2]).toBe(vapid.publicKey)
    const [header = "", claims = "", signature = ""] = (match?.[1] ?? "").split(
      "."
    )
    expect(
      await verify(fromB64url(signature), utf8(`${header}.${claims}`))
    ).toBe(true)
    const jwt = JSON.parse(Buffer.from(claims, "base64url").toString())
    expect(jwt.aud).toBe("https://fcm.googleapis.com")
    expect(jwt.sub).toBe("https://app.runtimedrift.dev")
    expect(jwt.exp).toBeGreaterThan(before)
    // RFC 8292 §2: no more than 24 hours ahead.
    expect(jwt.exp).toBeLessThanOrEqual(before + 24 * 60 * 60 + 5)
  })

  test("passes TTL, urgency and topic to the push service", async () => {
    const { request } = await send(201, {
      ttl: 600,
      urgency: "high",
      topic: "drafts-ready",
    })
    expect(request.headers.get("ttl")).toBe("600")
    expect(request.headers.get("urgency")).toBe("high")
    expect(request.headers.get("topic")).toBe("drafts-ready")
  })

  test("2xx is sent, logged with the host only", async () => {
    const logs = captureLogs()
    const { outcome } = await send(201)
    expect(outcome).toEqual({ status: "sent", pushStatus: 201 })
    const line = logs.expectLogged("foundation.push.sent", {
      level: "info",
      host: "fcm.googleapis.com",
      pushStatus: 201,
    })
    expect(JSON.stringify(line)).not.toContain("abc:def")
  })

  test.each([404, 410])("%i means the subscription is gone", async (status) => {
    const logs = captureLogs()
    const { outcome } = await send(status)
    expect(outcome).toEqual({ status: "expired", pushStatus: status })
    logs.expectLogged("foundation.push.expired", {
      level: "info",
      pushStatus: status,
    })
  })

  test.each([400, 403, 413, 429, 500])(
    "%i is rejected and logged as a warning",
    async (status) => {
      const logs = captureLogs()
      const { outcome } = await send(status)
      expect(outcome).toEqual({ status: "rejected", pushStatus: status })
      logs.expectLogged("foundation.push.rejected", {
        level: "warn",
        pushStatus: status,
      })
    }
  )

  test("never follows a redirect off the push service", async () => {
    const logs = captureLogs()
    const { request, outcome } = await send(301)
    expect(request.redirect).toBe("manual")
    expect(outcome).toEqual({ status: "rejected", pushStatus: 301 })
    logs.expectLogged("foundation.push.rejected", { pushStatus: 301 })
  })

  test("gives up on a push service that never answers", async () => {
    const { subscription } = await browser()
    const { vapid } = await vapidPair()
    const time = new AbortController()
    const within = vi.spyOn(AbortSignal, "timeout").mockReturnValue(time.signal)
    const asked = vi.spyOn(globalThis, "fetch").mockImplementation(
      (request) =>
        new Promise((_, reject) => {
          const { signal } = request as Request
          signal.addEventListener("abort", () => reject(new Error("time")))
        })
    )
    const sent = sendPush(subscription, payload, vapid, { ttl: 60 })
    await vi.waitUntil(() => asked.mock.calls.length === 1)
    time.abort()
    await expect(sent).rejects.toThrow("time")
    // Well within the minute a job has.
    expect(within).toHaveBeenCalledWith(10_000)
  })

  test("refuses an endpoint outside the push services, without fetching", async () => {
    const { subscription } = await browser()
    const { vapid } = await vapidPair()
    const fetchSpy = vi.spyOn(globalThis, "fetch")
    await expect(
      sendPush(
        { ...subscription, endpoint: "https://169.254.169.254/latest" },
        payload,
        vapid,
        { ttl: 60 }
      )
    ).rejects.toThrow("not a push service")
    expect(fetchSpy).not.toHaveBeenCalled()
  })
})

describe("isPushEndpoint", () => {
  test.each([
    "https://fcm.googleapis.com/fcm/send/abc",
    "https://fcm.googleapis.com/wp/abc",
    "https://updates.push.services.mozilla.com/wpush/v2/abc",
    "https://web.push.apple.com/abc",
    "https://wns2-par02p.notify.windows.com/w/?token=abc",
  ])("accepts %s", (url) => {
    expect(isPushEndpoint(url)).toBe(true)
  })

  test.each([
    "http://fcm.googleapis.com/fcm/send/abc",
    "https://fcm.googleapis.com:8443/fcm/send/abc",
    "https://evil.com/fcm.googleapis.com",
    "https://fcm.googleapis.com.evil.com/x",
    "https://notify.windows.com.evil.com/x",
    "https://user:pass@fcm.googleapis.com/x",
    "https://localhost/x",
    "not a url",
  ])("refuses %s", (url) => {
    expect(isPushEndpoint(url)).toBe(false)
  })
})
