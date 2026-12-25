import { expect, test, vi } from "vite-plus/test"
import { captureLogs } from "#test/support/logs.ts"
import { pushSender } from "./push"

const base64Url = (bytes: ArrayBuffer) =>
  Buffer.from(bytes).toString("base64url")

async function newKeys(name: "ECDSA" | "ECDH") {
  const pair = await crypto.subtle.generateKey(
    { name, namedCurve: "P-256" },
    true,
    name === "ECDSA" ? ["sign"] : ["deriveBits"]
  )
  const { d = "" } = await crypto.subtle.exportKey("jwk", pair.privateKey)
  const raw = await crypto.subtle.exportKey("raw", pair.publicKey)
  return { privateKey: d, publicKey: base64Url(raw) }
}

const message = { title: "A", body: "B", url: "/" } as const

test("sends with this app's keys", async () => {
  captureLogs()
  const { privateKey, publicKey } = await newKeys("ECDSA")
  const fetched = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValue(new Response(null, { status: 201 }))
  const to = {
    endpoint: "https://fcm.googleapis.com/fcm/send/phone",
    expirationTime: null,
    keys: {
      p256dh: (await newKeys("ECDH")).publicKey,
      auth: Buffer.alloc(16, 1).toString("base64url"),
    },
  }
  const send = pushSender(privateKey, publicKey)
  expect(await send(to, message, { ttl: 60 })).toEqual({
    status: "sent",
    pushStatus: 201,
  })
  const request = fetched.mock.calls[0]?.[0] as Request
  expect(request.headers.get("authorization")).toContain(`k=${publicKey}`)
})

test("without its private key it says what is missing", async () => {
  await expect(
    pushSender(undefined)(undefined as never, message, { ttl: 60 })
  ).rejects.toThrow("VAPID_PRIVATE_KEY is not set")
  await expect(
    pushSender(undefined)(undefined as never, message, { ttl: 60 })
  ).rejects.toMatchObject({ name: "PushKeyMissing" })
})
