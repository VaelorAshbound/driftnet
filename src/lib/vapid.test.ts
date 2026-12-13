import { describe, expect, test } from "vite-plus/test"
import { VAPID_PUBLIC_KEY, VAPID_SUBJECT } from "./vapid"

describe("VAPID identity", () => {
  test("the public key is an uncompressed P-256 point", async () => {
    const raw = new Uint8Array(Buffer.from(VAPID_PUBLIC_KEY, "base64url"))
    expect(raw.length).toBe(65)
    expect(raw[0]).toBe(4)
    const key = await crypto.subtle.importKey(
      "raw",
      raw,
      { name: "ECDSA", namedCurve: "P-256" },
      true,
      ["verify"]
    )
    expect(key.type).toBe("public")
  })

  test("the subject is the app's https URL, not an email", () => {
    expect(VAPID_SUBJECT).toBe("https://app.runtimedrift.dev")
  })
})
