import { expect, test } from "vite-plus/test"
import { LIVE_HOST, siteKeyFor, TEST_SITE_KEY } from "./turnstile.ts"

test("the live app has a widget of its own, every other host the test one", () => {
  // Cloudflare's test keys begin with 1x, 2x or 3x.
  expect(siteKeyFor(LIVE_HOST)).toMatch(/^0x4[\w-]{20,}$/)
  for (const host of ["localhost", "127.0.0.1", `${LIVE_HOST}.example.com`])
    expect(siteKeyFor(host)).toBe(TEST_SITE_KEY)
})
