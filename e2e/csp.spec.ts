import { expect, test } from "@playwright/test"
import {
  NO_CONTENT_CSP,
  pageCsp,
  pageHeaders,
  signInCsp,
  withReports,
} from "../src/lib/csp"

// DN-6 acceptance, in workerd: every page has a strict policy with its own
// nonce on every script and style tag; nothing on the page breaks it; and
// a script without the nonce really is refused.
function nonceOf(policy: string | undefined): string {
  return /'nonce-([A-Za-z0-9_-]+)'/.exec(policy ?? "")?.[1] ?? ""
}

/** As Playwright names them. */
const headersOf = (policy: string) =>
  Object.fromEntries(
    Object.entries(pageHeaders(policy)).map(([k, v]) => [k.toLowerCase(), v])
  )

for (const path of ["/", "/no-such-page"]) {
  test(`${path}: the page policy, its nonce on every script and style`, async ({
    request,
  }) => {
    const res = await request.get(path)
    const policy = res.headers()["content-security-policy"]
    const nonce = nonceOf(policy)
    expect(nonce).toMatch(/^[A-Za-z0-9_-]{22}$/)
    expect(policy).toBe(withReports(pageCsp(nonce)))
    // DN-31: what it refuses is reported, and Trusted Types report too.
    expect(res.headers()).toMatchObject(headersOf(pageCsp(nonce)))
    expect(policy).not.toMatch(/unsafe-|\*/)
    // A stored copy would reuse the nonce.
    expect(res.headers()["cache-control"]).toBe("private, no-store")

    const html = await res.text()
    const tags = html.match(/<(script|style)\b[^>]*>/g) ?? []
    expect(tags.length).toBeGreaterThan(0)
    for (const tag of tags) expect(tag).toContain(`nonce="${nonce}"`)
    expect(html).not.toMatch(/\sstyle="/)
    // The nonce Start hands to client code matches the header's.
    expect(html).toContain(`<meta property="csp-nonce" content="${nonce}"`)
  })
}

test("only the sign-in page lets Turnstile's frame in", async ({ request }) => {
  const res = await request.get("/sign-in")
  const policy = res.headers()["content-security-policy"]
  expect(policy).toBe(withReports(signInCsp(nonceOf(policy))))
  expect(res.headers()["cache-control"]).toBe("private, no-store")
})

test("each page load gets a new nonce", async ({ request }) => {
  const a = nonceOf(
    (await request.get("/")).headers()["content-security-policy"]
  )
  const b = nonceOf(
    (await request.get("/")).headers()["content-security-policy"]
  )
  expect(a).not.toBe(b)
})

test("JSON gets the allow-nothing policy", async ({ request }) => {
  const res = await request.get("/api/nope")
  expect(res.headers()["content-security-policy"]).toBe(NO_CONTENT_CSP)
})

test("the page runs without a single CSP violation", async ({ page }) => {
  await page.addInitScript(() => {
    const seen: string[] = []
    Object.assign(window, { __cspViolations: seen })
    document.addEventListener("securitypolicyviolation", (e) => {
      seen.push(`${e.violatedDirective} ${e.blockedURI}`)
    })
  })
  const consoleErrors: string[] = []
  page.on("console", (m) => {
    if (m.type() === "error") consoleErrors.push(m.text())
  })
  await page.goto("/")
  await page.waitForLoadState("networkidle")
  expect(await page.evaluate(() => window.__cspViolations)).toEqual([])
  expect(
    consoleErrors.filter((t) => /Content Security Policy/i.test(t))
  ).toEqual([])

  // The policy is enforced, not only sent: an inline script without the
  // nonce is refused and reported.
  await page.evaluate(() => {
    const s = document.createElement("script")
    // Vouched for, so that only the missing nonce is wrong with it.
    const { trustedTypes } = window as unknown as {
      trustedTypes: {
        createPolicy: (
          name: string,
          rules: { createScript: (code: string) => string }
        ) => { createScript: (code: string) => string }
      }
    }
    s.textContent = trustedTypes
      .createPolicy("test", { createScript: (code) => code })
      .createScript("window.__ranWithoutNonce = true")
    document.head.appendChild(s)
  })
  await expect
    .poll(() => page.evaluate(() => window.__cspViolations.length))
    .toBe(1)
  expect(await page.evaluate(() => "__ranWithoutNonce" in window)).toBe(false)
})

// The root renders through shellComponent (DN-6 review): a hydration
// mismatch would only show as a console error, which the CSP test filters.
for (const path of ["/", "/no-such-page"]) {
  test(`${path}: loads and hydrates with no console or page errors`, async ({
    page,
    baseURL,
  }) => {
    const ownUrl = new URL(path, baseURL).href
    const errors: string[] = []
    page.on("console", (m) => {
      if (m.type() !== "error" && m.type() !== "warning") return
      // The 404 page's own status is logged as a failed load: expected.
      const own404 =
        m.location().url === ownUrl && m.text().includes("status of 404")
      if (!own404) errors.push(m.text())
    })
    page.on("pageerror", (e) => errors.push(e.message))
    const res = await page.goto(path)
    expect(res?.status()).toBe(path === "/" ? 200 : 404)
    await page.waitForLoadState("networkidle")
    expect(errors).toEqual([])
  })
}

declare global {
  interface Window {
    __cspViolations: string[]
  }
}
