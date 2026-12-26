import { describe, expect, test } from "vite-plus/test"
import { captureLogs } from "../../../../test/support/logs.ts"
import { hashWith, type Mark } from "./hash.ts"

const site: Mark = { type: "domain", value: "larkhaven.example" }

describe("a hash of who was deleted", () => {
  test("is HMAC-SHA-256 with the key, of what it is and its value", () => {
    // printf %s domain:larkhaven.example | openssl dgst -sha256 -hmac "made up"
    const hash = Buffer.from(hashWith(() => "made up")(site), "base64url")
    expect(hash.toString("hex")).toBe(
      "bde30a22fee5a7f6d8ad1deb8b362f456b7d6b5bc2b40eb25ff25c0506165a42"
    )
  })

  test("is another one with another key, value or kind", () => {
    const hashOf = hashWith(() => "made up")
    const all = [
      hashOf(site),
      hashWith(() => "another")(site),
      hashOf({ ...site, value: "harbour.example" }),
      hashOf({ ...site, type: "email" }),
    ]
    expect(new Set(all).size).toBe(all.length)
  })

  test("doesn't change with a space or a line that was pasted with it", () => {
    expect(hashWith(() => " made up\n")(site)).toBe(
      hashWith(() => "made up")(site)
    )
  })

  test.each([undefined, "", " \n"])("throws without a key (%j)", (key) => {
    const logs = captureLogs()
    expect(() => hashWith(() => key)).toThrow("LEAD_HASH_KEY is not set")
    logs.expectLogged("leads.hash-key.missing", { level: "error" })
  })
})
