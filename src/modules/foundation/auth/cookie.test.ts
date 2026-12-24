import { expect, test } from "vite-plus/test"
import { hasSessionCookie } from "./cookie.ts"

// DN-19: with real cookies in test/session.test.ts.
test("without our secret no cookie counts", async () => {
  const cookie = "__Host-driftnet.session_token=anything.signed"
  const request = new Request("https://app.example.com/", {
    headers: { cookie },
  })
  expect(await hasSessionCookie(request, undefined)).toBe(false)
  expect(await hasSessionCookie(request, "")).toBe(false)
})
