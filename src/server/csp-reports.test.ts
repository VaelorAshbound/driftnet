import { describe, expect, test } from "vite-plus/test"
import { captureLogs } from "#test/support/logs.ts"
import { signInCsp, withReports } from "#/lib/csp"
import { cspReports } from "./csp-reports"
import type { Limiter } from "./rate-limit"

const OWN = "https://app.example.test"
const allow: Limiter = { limit: async () => ({ success: true }) }
const deny: Limiter = { limit: async () => ({ success: false }) }

const body = {
  documentURL: `${OWN}/leads?q=Jane+Sample#top`,
  effectiveDirective: "script-src-elem",
  disposition: "enforce",
  blockedURL: "https://cdn.example.test/x.js?key=1",
  sourceFile: `${OWN}/assets/index-abc.js`,
  lineNumber: 10,
  columnNumber: 5,
  sample: "alert('Jane Sample')",
  originalPolicy: withReports(signInCsp("abcdefghijklmnopqrstuv")),
  referrer: "",
  statusCode: 200,
}
const violation = (over: object = {}) => ({
  type: "csp-violation",
  age: 1,
  url: body.documentURL,
  user_agent: "Browser",
  body: { ...body, ...over },
})

function post(
  what: unknown,
  headers: Record<string, string> = {},
  limiter = allow
) {
  return cspReports.request(
    `${OWN}/`,
    {
      method: "POST",
      headers: { "content-type": "application/reports+json", ...headers },
      body: typeof what === "string" ? what : JSON.stringify(what),
    },
    { CSP_REPORTS_LIMITER: limiter }
  )
}

describe("POST /api/csp-reports", () => {
  test("logs each violation by name: paths only, never the script's text", async () => {
    const logs = captureLogs()
    const answer = await post([violation()])
    expect([answer.status, await answer.text()]).toEqual([204, ""])
    logs.expectLogged("csp.violation.reported", {
      level: "warn",
      directive: "script-src-elem",
      disposition: "enforce",
      route: "/leads",
      blocked: "https://cdn.example.test/x.js",
      source: "/assets/index-abc.js",
      line: 10,
      column: 5,
      count: 1,
    })
    expect(JSON.stringify(logs.lines)).not.toMatch(/Jane|key=1|alert/)
  })

  test("a page that breaks badly fits: twenty lines, repeats counted", async () => {
    const logs = captureLogs()
    const answer = await post(
      Array.from({ length: 100 }, (_, i) =>
        violation({ lineNumber: i < 50 ? 1 : i })
      )
    )
    expect(answer.status).toBe(204)
    expect(logs.lines).toHaveLength(20)
    logs.expectLogged("csp.violation.reported", { line: 1, count: 50 })
    logs.expectLogged("csp.violation.reported", { line: 50, count: 1 })
  })

  test.each([
    ["inline", "inline"],
    ["trusted-types-sink", "trusted-types-sink"],
    ["data:text/html,Jane", "data:"],
    ["blob", "blob"],
    ["foo?q=Jane Sample\n[error] made up", undefined],
    ["", undefined],
    [null, undefined],
  ])("blocked %j is logged as %j", async (blockedURL, blocked) => {
    const logs = captureLogs()
    await post([violation({ blockedURL, sourceFile: null, lineNumber: null })])
    logs.expectLogged("csp.violation.reported", { blocked, source: undefined })
    expect(JSON.stringify(logs.lines)).not.toContain("Jane")
  })

  test("an extension's, another kind's and a broken one are left out", async () => {
    const logs = captureLogs()
    const answer = await post([
      violation({ blockedURL: "chrome-extension" }),
      violation({ sourceFile: "safari-web-extension" }),
      violation({ blockedURL: "chrome-extension://abc/x.js" }),
      violation({ sourceFile: "moz-extension://abc/x.js" }),
      { type: "deprecation", body: { id: "x" } },
      { type: "csp-violation", body: { disposition: "maybe" } },
      violation({ effectiveDirective: "script-src\n[error] made up" }),
    ])
    expect(answer.status).toBe(204)
    expect(logs.lines).toEqual([])
  })

  test("refuses other sites, other types, and what isn't a list of reports", async () => {
    const statuses = async (answers: (Response | Promise<Response>)[]) =>
      Promise.all(answers.map(async (answer) => (await answer).status))
    expect(
      await statuses([
        post([], { "sec-fetch-site": "cross-site" }),
        post([], { origin: "https://runtimedrift.dev" }),
        post([], { "content-type": "application/json" }),
        post("{not json"),
        post({ type: "csp-violation" }),
        post(Array.from({ length: 101 }, () => violation())),
        post([violation({ sample: "x".repeat(140_000) })]),
      ])
    ).toEqual([403, 403, 415, 422, 422, 422, 413])
  })

  test("never says back what it was sent", async () => {
    const answer = await post([{ type: 1, body: "Jane Sample" }])
    expect(answer.status).toBe(422)
    expect(await answer.text()).not.toContain("Jane")
  })

  test("too many from one network: 429, and when to try again", async () => {
    const logs = captureLogs()
    const keys: string[] = []
    const answer = await post(
      [violation()],
      { "cf-connecting-ip": "203.0.113.7" },
      {
        limit: async ({ key }) => {
          keys.push(key)
          return deny.limit({ key })
        },
      }
    )
    expect(keys).toEqual(["203.0.113.7"])
    expect([answer.status, answer.headers.get("retry-after")]).toEqual([
      429,
      "60",
    ])
    logs.expectLogged("csp.report.rate-limited", { level: "warn" })
  })
})
