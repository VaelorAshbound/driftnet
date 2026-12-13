// Live check after a deploy (DN-6): asks the deployed app what a visitor
// would and checks every answer class carries the security headers, pages
// their own nonce policy and no-store, plain http redirects to https on the
// same host, the owner's health check reaches the database through
// Hyperdrive (HEALTH_TOKEN from the shell or .env), and
// the Void trigger routes we patched out stay gone. Prints one line per
// check, never a body.
// Usage: node scripts/live-check.ts [--origin https://app.runtimedrift.dev]
// Exit: 0 every check passed, 1 a check failed, 2 bad arguments.
// Uses two of HEALTH_LIMITER's 30 requests a minute.
import { existsSync } from "node:fs"
import { pathToFileURL } from "node:url"
import { NO_CONTENT_CSP, pageCsp } from "../src/lib/csp.ts"
import { SECURITY_HEADERS } from "../src/server/security-headers.ts"

export const DEFAULT_ORIGIN = "https://app.runtimedrift.dev"

export type Fetch = (url: string, init?: RequestInit) => Promise<Response>
export type Check = { name: string; ok: boolean; detail?: string }

type Expect = {
  status: number
  /** "page": the nonce policy; "none": the allow-nothing one. */
  csp?: "page" | "none"
  headers?: Record<string, string>
  /** Checked against the body text. */
  body?: (text: string) => string | null
}

function nonceOf(policy: string): string {
  return /'nonce-([A-Za-z0-9_-]+)'/.exec(policy)?.[1] ?? ""
}

function problems(res: Response, text: string, want: Expect): string[] {
  const out: string[] = []
  if (res.status !== want.status) {
    out.push(`status ${res.status}, want ${want.status}`)
  }
  if (want.csp) {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      if (res.headers.get(name) !== value) out.push(`${name} missing or wrong`)
    }
    const policy = res.headers.get("content-security-policy") ?? ""
    const expected =
      want.csp === "page" ? pageCsp(nonceOf(policy) || "x") : NO_CONTENT_CSP
    if (policy !== expected) out.push("Content-Security-Policy wrong")
  }
  for (const [name, value] of Object.entries(want.headers ?? {})) {
    const got = res.headers.get(name)
    if (value === "*" ? !got : got !== value) {
      out.push(`${name} ${got === null ? "missing" : `is ${got}`}`)
    }
  }
  const bodyProblem = want.body?.(text)
  if (bodyProblem) out.push(bodyProblem)
  return out
}

const PAGE = {
  csp: "page",
  headers: { "Cache-Control": "private, no-store", "x-request-id": "*" },
} as const

type Step = [
  method: string,
  url: string,
  name: string,
  want: Expect,
  headers?: Record<string, string>,
]

/** `healthToken`: HEALTH_TOKEN, for the owner's database check. */
export async function liveChecks(
  fetchFn: Fetch,
  origin: string,
  healthToken: string | undefined
): Promise<Check[]> {
  const host = new URL(origin).host
  const plan: Step[] = [
    ["GET", `${origin}/`, "GET /", { status: 200, ...PAGE }],
    [
      "GET",
      `${origin}/no-such-page`,
      "GET /no-such-page",
      { status: 404, ...PAGE },
    ],
    [
      "GET",
      `${origin}/api/health`,
      "GET /api/health",
      {
        status: 200,
        csp: "none",
        headers: { "Cache-Control": "no-store", "x-request-id": "*" },
        body: (t) => (t === '{"status":"ok"}' ? null : "body is not ok"),
      },
    ],
    // The owner's check: select 1 as the app role through Hyperdrive.
    [
      "GET",
      `${origin}/api/health/db`,
      "GET /api/health/db",
      {
        status: 200,
        csp: "none",
        headers: { "Cache-Control": "no-store", "x-request-id": "*" },
        body: (t) => (t === '{"status":"ok"}' ? null : "body is not ok"),
      },
      { "x-health-token": healthToken ?? "" },
    ],
    [
      "GET",
      `${origin}/api/nope`,
      "GET /api/nope",
      {
        status: 404,
        csp: "none",
        headers: { "Cache-Control": "no-store", "x-request-id": "*" },
      },
    ],
    [
      "GET",
      `${origin}/robots.txt`,
      "GET /robots.txt",
      {
        status: 200,
        csp: "none",
        body: (t) => (/^Disallow: \/$/m.test(t) ? null : "crawling allowed"),
      },
    ],
    [
      "GET",
      `http://${host}/`,
      "GET http:// redirects",
      { status: 301, headers: { Location: `https://${host}/` } },
    ],
    // Patched out of Void's wrapper (patches/void@1.14.0.patch): they fall
    // through to the app's 404 page, headers, page policy and all.
    [
      "POST",
      `${origin}/__void/queue`,
      "POST /__void/queue",
      { status: 404, ...PAGE },
    ],
    [
      "POST",
      `${origin}/__void/scheduled`,
      "POST /__void/scheduled",
      { status: 404, ...PAGE },
    ],
    // Void's deploy polls it; it answers before the app, so without our
    // headers (gotchas, "Void deploy wrapper routes outside the app").
    ["GET", `${origin}/__void/ready`, "GET /__void/ready", { status: 200 }],
  ]

  const checks: Check[] = []
  for (const [method, url, name, want, headers] of plan) {
    if (headers?.["x-health-token"] === "") {
      checks.push({ name, ok: false, detail: "HEALTH_TOKEN not set" })
      continue
    }
    try {
      const res = await fetchFn(url, { method, redirect: "manual", headers })
      const found = problems(res, await res.text(), want)
      checks.push(
        found.length
          ? { name, ok: false, detail: found.join("; ") }
          : { name, ok: true }
      )
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      checks.push({ name, ok: false, detail: `request failed: ${message}` })
    }
  }
  return checks
}

async function main(argv: string[]): Promise<number> {
  const at = argv.indexOf("--origin")
  const origin = at >= 0 ? argv[at + 1] : DEFAULT_ORIGIN
  if (!origin) {
    console.error("live-check: --origin needs a value")
    return 2
  }
  // The token comes from the shell or .env (the same value as the Worker
  // secret); it is sent, never printed.
  if (!process.env.HEALTH_TOKEN && existsSync(".env")) {
    process.loadEnvFile(".env")
  }
  const checks = await liveChecks(
    (url, init) => fetch(url, init),
    origin,
    process.env.HEALTH_TOKEN
  )
  for (const c of checks) {
    console.log(
      `${c.ok ? "pass" : "FAIL"}  ${c.name}${c.detail ? `: ${c.detail}` : ""}`
    )
  }
  const failed = checks.filter((c) => !c.ok).length
  console.log(
    failed ? `live-check: ${failed} failed` : "live-check: all passed"
  )
  return failed ? 1 : 0
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  process.exitCode = await main(process.argv.slice(2))
}
