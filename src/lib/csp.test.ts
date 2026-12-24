import { describe, expect, test } from "vite-plus/test"
import { NO_CONTENT_CSP, newNonce, pageCsp, signInCsp, SW_CSP } from "./csp"

const directives = (policy: string) =>
  Object.fromEntries(
    policy.split(";").map((d) => {
      const [name = "", ...values] = d.trim().split(/\s+/)
      return [name, values]
    })
  )

describe("pageCsp", () => {
  const policy = directives(pageCsp("abc123"))

  test("scripts and styles only from this origin or with the page's nonce", () => {
    expect(policy["script-src"]).toEqual(["'self'", "'nonce-abc123'"])
    expect(policy["style-src"]).toEqual(["'self'", "'nonce-abc123'"])
  })

  test("everything else starts from nothing", () => {
    expect(policy["default-src"]).toEqual(["'none'"])
    expect(policy["base-uri"]).toEqual(["'none'"])
    expect(policy["frame-ancestors"]).toEqual(["'none'"])
    expect(policy["form-action"]).toEqual(["'self'"])
  })

  test("never unsafe-inline, unsafe-eval, wildcards or other hosts", () => {
    for (const values of Object.values(policy)) {
      for (const value of values) {
        expect(value).toMatch(/^'(self|none|nonce-abc123)'$/)
      }
    }
  })

  test("refuses a nonce that could break out of the header", () => {
    expect(() => pageCsp("a'; script-src *")).toThrow("not a nonce")
    expect(() => pageCsp("")).toThrow("not a nonce")
  })
})

describe("signInCsp", () => {
  test("is the page's, and lets Turnstile's frame in", () => {
    expect(directives(signInCsp("abc123"))).toEqual({
      ...directives(pageCsp("abc123")),
      "frame-src": ["https://challenges.cloudflare.com"],
    })
    expect(() => signInCsp("a'; script-src *")).toThrow("not a nonce")
  })
})

describe("NO_CONTENT_CSP", () => {
  test("allows nothing: for JSON, files and any answer that is not a page", () => {
    expect(directives(NO_CONTENT_CSP)).toEqual({
      "default-src": ["'none'"],
      "base-uri": ["'none'"],
      "frame-ancestors": ["'none'"],
      "form-action": ["'none'"],
    })
  })
})

describe("newNonce", () => {
  test("128 random bits, base64url, different each time", () => {
    const seen = new Set(Array.from({ length: 50 }, () => newNonce()))
    expect(seen.size).toBe(50)
    for (const nonce of seen) expect(nonce).toMatch(/^[A-Za-z0-9_-]{22}$/)
  })
})

describe("SW_CSP", () => {
  test("the service worker may fetch its own origin and nothing else", () => {
    expect(SW_CSP).toBe(
      "default-src 'none'; connect-src 'self'; img-src 'self'"
    )
  })
})
