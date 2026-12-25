import { mkdirSync, readFileSync } from "node:fs"
import { stripVTControlCharacters } from "node:util"
import { expect, test } from "@playwright/test"
import { SCREENS } from "./screens"
import { httpsFront } from "./support/https-front"

// DN-31: what the page's policy refuses is reported, and nothing on any screen
// is reported by Trusted Types.
for (const path of Object.keys(SCREENS)) {
  test(`${path}: nothing for the policies to report`, async ({ page }) => {
    await page.addInitScript(() => {
      const seen: string[] = []
      Object.assign(window, { __reported: seen })
      document.addEventListener("securitypolicyviolation", (e) => {
        seen.push(`${e.violatedDirective} ${e.blockedURI} ${e.sample}`)
      })
    })
    // Its own code isn't ours to judge.
    await page.route("https://challenges.cloudflare.com/**", (route) =>
      route.abort()
    )
    await page.goto(path)
    await page.waitForLoadState("networkidle")
    expect(
      await page.evaluate(
        () => (window as { __reported?: string[] }).__reported
      )
    ).toEqual([])
  })
}

test("what is refused reaches the log, by the browser's own report", async ({
  playwright,
  baseURL,
}, testInfo) => {
  mkdirSync(testInfo.outputDir, { recursive: true })
  const front = await httpsFront(String(baseURL), testInfo.outputDir)
  // The whole Chromium: the small one for tests reports nothing. It collects
  // reports for a minute, but for this.
  const browser = await playwright.chromium.launch({
    channel: "chromium",
    args: ["--short-reporting-delay"],
  })
  try {
    const page = await browser.newPage({ ignoreHTTPSErrors: true })
    const answer = await page.goto(`${front.origin}/sign-in?why=signed-out`)
    expect(answer?.headers()).toMatchObject({
      "reporting-endpoints": 'csp="/api/csp-reports"',
      "content-security-policy-report-only":
        "require-trusted-types-for 'script'; report-to csp",
    })
    const name = `refused-${crypto.randomUUID().slice(0, 8)}`
    await page.evaluate((file) => {
      const image = new Image()
      image.src = `https://example.com/${file}?token=secret`
    }, name)
    const log = () =>
      stripVTControlCharacters(readFileSync(".e2e/server.log", "utf8"))
        .split(/\n(?=\{)/)
        .find((block) => block.includes(name)) ?? ""
    await expect.poll(log, { timeout: 15_000 }).not.toBe("")
    expect(log()).toContain("event: 'csp.violation.reported'")
    expect(log()).toContain("directive: 'img-src'")
    expect(log()).toContain("route: '/sign-in'")
    expect(log()).not.toMatch(/token|secret|signed-out/)
  } finally {
    await browser.close()
    await front.close()
  }
})
