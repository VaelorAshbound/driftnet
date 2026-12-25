// Live check after a deploy (DN-6): asks the deployed app what a visitor
// would and checks every page sends them to sign in (DN-17), every answer
// class carries the security headers, the sign-in page its own nonce policy,
// no-store and no script without its nonce, the build's hashed files a year-long cache, plain http redirects to https on
// the same host, the owner's health check reaches the database through
// Hyperdrive, no Void route starts a queue, a cron or a migration from
// outside, and the version that is live is the one in dist/. Prints one line
// per check, never a body or the token.
// Usage: node scripts/live-check.ts [--origin https://app.runtimedrift.dev]
// Token: LIVE_HEALTH_TOKEN from the shell or .env, the production
// HEALTH_TOKEN secret. Its own name, so the local Worker under `vp dev`
// never takes it as its own HEALTH_TOKEN. Sent only to the production app
// over https, or to this machine.
// Exit: 0 every check passed, 1 a check failed, 2 bad arguments.
// Uses two of HEALTH_LIMITER's 30 requests a minute.
import { existsSync, readFileSync } from "node:fs"
import { pathToFileURL } from "node:url"
import {
  NO_CONTENT_CSP,
  signInCsp,
  SW_CSP,
  pageHeaders,
  withReports,
} from "../src/lib/csp.ts"
import { signInFor } from "../src/lib/sign-in-page.ts"
import { siteKeyFor, TOKEN_HEADER } from "../src/lib/turnstile.ts"
import { SECURITY_HEADERS } from "../src/server/security-headers.ts"

export const DEFAULT_ORIGIN = "https://app.runtimedrift.dev"

/** As HEALTH_TOKEN_MIN_LENGTH in src/server/health.ts (a test pins it). */
export const TOKEN_MIN_LENGTH = 32

/** A request that hangs (a stuck Hyperdrive ping) fails after this. */
export const REQUEST_TIMEOUT_MS = 15_000

export type Fetch = (url: string, init?: RequestInit) => Promise<Response>

export type Check = { name: string; ok: boolean; detail?: string }

/** One request as a check sends it: redirects are read, not followed. */
function request(
  fetchFn: Fetch,
  url: string,
  init: {
    method: string
    headers?: Record<string, string> | undefined
    body?: string
  }
): Promise<Response> {
  return fetchFn(url, {
    ...init,
    redirect: "manual",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })
}

type Expect = {
  status: number
  /** "page": the sign-in page's nonce policy, the one page a visitor gets;
   * "none": the allow-nothing one; "worker": the service worker's (same
   * origin only, DN-10). */
  csp?: "page" | "none" | "worker"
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
    const nonce = nonceOf(policy)
    const expected = {
      page: withReports(signInCsp(nonce || "x")),
      none: NO_CONTENT_CSP,
      worker: SW_CSP,
    }[want.csp]
    if (policy !== expected) out.push("Content-Security-Policy wrong")
    if (want.csp === "page") {
      for (const [name, value] of Object.entries(pageHeaders("")))
        if (
          name !== "Content-Security-Policy" &&
          res.headers.get(name) !== value
        )
          out.push(`${name} missing or wrong`)
      out.push(...scriptProblems(text, nonce))
    }
    if (res.headers.has("clear-site-data"))
      out.push(
        "Clear-Site-Data set: an emergency build left in place? (ADR 0002)"
      )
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

/** The value of a tag's first nonce attribute (browsers use the first). */
function nonceAttribute(tag: string): string | undefined {
  const found = /\snonce\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/i.exec(tag)
  return found ? (found[1] ?? found[2] ?? found[3]) : undefined
}

/**
 * Every script and style on a page carries the page's nonce: anything else
 * was added on the way (Rocket Loader, email obfuscation, Web Analytics'
 * beacon from static.cloudflareinsights.com, an app or a worker in front)
 * and the page policy blocks it. The two Cloudflare names are a second
 * guard.
 */
function scriptProblems(html: string, nonce: string): string[] {
  const out: string[] = []
  const tags = html.match(/<(?:script|style)\b[^>]*>/gi) ?? []
  const unsigned = tags.filter((tag) => !nonce || nonceAttribute(tag) !== nonce)
  if (unsigned.length) {
    out.push(`${unsigned.length} script(s) or style(s) without the nonce`)
  }
  for (const name of ["/cdn-cgi/", "cloudflareinsights.com"]) {
    if (html.includes(name)) out.push(`Cloudflare injected ${name} into it`)
  }
  return out
}

/** The sign-in page: the only one a visitor gets to see. */
const PAGE: Expect = {
  status: 200,
  csp: "page",
  headers: { "Cache-Control": "private, no-store", "x-request-id": "*" },
}

/** Pages are asked for as a browser would: some injections only reach those. */
const AS_BROWSER = { accept: "text/html,application/xhtml+xml" }

/** Both health checks: 200 {"status":"ok"}, JSON headers, never stored. */
const HEALTH_OK: Expect = {
  status: 200,
  csp: "none",
  headers: { "Cache-Control": "no-store", "x-request-id": "*" },
  body: (t) => (t === '{"status":"ok"}' ? null : "body is not ok"),
}

/** The first hashed build script the home page loads. */
function firstAsset(html: string): string | undefined {
  return /<script[^>]*\ssrc="(\/assets\/[\w.-]+\.js)"/.exec(html)?.[1]
}

function readyBody(text: string): string | null {
  try {
    const body: unknown = JSON.parse(text)
    const ready =
      typeof body === "object" && body !== null && "ready" in body
        ? body.ready
        : undefined
    return ready === true ? null : "body is not ready: true"
  } catch {
    return "body is not JSON"
  }
}

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"])
const PRODUCTION_HOST = new URL(DEFAULT_ORIGIN).hostname

/**
 * The production token goes to the production app over https, or to this
 * machine: never to a typo, a lookalike host or another deploy.
 */
export function mayCarryToken(origin: URL): boolean {
  if (LOOPBACK.has(origin.hostname)) return true
  return (
    origin.protocol === "https:" &&
    origin.hostname === PRODUCTION_HOST &&
    origin.port === ""
  )
}

/** Printable ASCII only: anything else makes fetch quote it in its error. */
function tokenProblem(token: string): string | null {
  if (!/^[\x21-\x7e]+$/.test(token)) {
    return "LIVE_HEALTH_TOKEN has characters a header can't carry"
  }
  if (token.length < TOKEN_MIN_LENGTH) {
    return `LIVE_HEALTH_TOKEN is shorter than ${TOKEN_MIN_LENGTH} characters`
  }
  return null
}

/** The owner's check: select 1 as the app role through Hyperdrive. */
function databaseStep(
  step: Step,
  origin: URL,
  healthToken: string | undefined
): Step {
  if (!healthToken) return { ...step, cannotRun: "LIVE_HEALTH_TOKEN not set" }
  const malformed = tokenProblem(healthToken)
  if (malformed) return { ...step, cannotRun: malformed }
  if (!mayCarryToken(origin)) {
    const cannotRun = `token only sent to ${PRODUCTION_HOST} or this machine`
    return { ...step, cannotRun }
  }
  return { ...step, headers: { "x-health-token": healthToken } }
}

type Step = {
  name: string
  method: string
  want: Expect
  /** A URL, or one built from the home page (null: it can't be built). */
  url: string | ((home: string) => string | null)
  headers?: Record<string, string>
  /** Set: the check fails with this reason, nothing is sent. */
  cannotRun?: string
  /** The page that the answer sends a visitor to. */
  sendsTo?: string
  /** The home page: later steps read the body of where it leads. */
  isHome?: true
}

/** `healthToken`: the production HEALTH_TOKEN, for the database check. */
export async function liveChecks(
  fetchFn: Fetch,
  originUrl: URL,
  healthToken: string | undefined
): Promise<Check[]> {
  const { origin, host } = originUrl
  const at = (method: string, path: string, want: Expect): Step => ({
    name: `${method} ${path}`,
    url: `${origin}${path}`,
    method,
    want,
  })
  /** No page without signing in, wherever a visitor knocks (ADR 0008). */
  const page = (method: string, path: string): Step => {
    const location = signInFor(method === "GET" ? path : undefined)
    return {
      ...at(method, path, {
        status: 303,
        csp: "none",
        headers: {
          Location: location,
          "Cache-Control": "no-store",
          "x-request-id": "*",
        },
      }),
      headers: AS_BROWSER,
      sendsTo: `${origin}${location}`,
    }
  }
  const plan: Step[] = [
    { ...page("GET", "/"), isHome: true },
    page("GET", "/no-such-page"),
    {
      name: "GET /assets/ (first script on /)",
      method: "GET",
      url: (home) => {
        const path = firstAsset(home)
        return path ? `${origin}${path}` : null
      },
      // Served by public/_headers, never by the Worker.
      want: {
        status: 200,
        csp: "none",
        headers: { "Cache-Control": "public, max-age=31536000, immutable" },
      },
    },
    at("GET", "/api/health", HEALTH_OK),
    databaseStep(
      at("GET", "/api/health/db", HEALTH_OK),
      originUrl,
      healthToken
    ),
    at("GET", "/api/nope", {
      status: 404,
      csp: "none",
      headers: { "Cache-Control": "no-store", "x-request-id": "*" },
    }),
    at("GET", "/robots.txt", {
      status: 200,
      csp: "none",
      headers: { "Cache-Control": "public, max-age=0, must-revalidate" },
      body: (t) => (/^Disallow: \/$/m.test(t) ? null : "crawling allowed"),
    }),
    {
      name: "GET http:// redirects",
      url: `http://${host}/`,
      method: "GET",
      want: { status: 301, headers: { Location: `https://${host}/` } },
    },
    // Patched out of Void's wrapper (patches/void@1.14.0.patch): they fall
    // through to the app, which sends them to sign in like any other.
    page("POST", "/__void/queue"),
    page("POST", "/__void/scheduled"),
    // Changes tables, on Void's own platform. A deploy like ours doesn't get
    // it (test/void-patch.test.ts); this asks the app that is live.
    page("POST", "/__void/migrate"),
    // Void's deploy polls it; it answers before the app, so without our
    // headers (gotchas, "Void deploy wrapper routes outside the app").
    at("GET", "/__void/ready", { status: 200, body: readyBody }),
  ]

  const checks: Check[] = []
  let home: string | undefined
  // A nonce seen twice means a page came from a cache, and its policy with
  // it: one nonce for everyone is no nonce.
  const nonces = new Set<string>()
  for (const { name, method, want, headers, cannotRun, ...step } of plan) {
    const url = typeof step.url === "string" ? step.url : step.url(home ?? "")
    if (cannotRun || url === null) {
      const detail =
        cannotRun ??
        (home === undefined
          ? "home page not loaded"
          : "no /assets/ script on the home page")
      checks.push({ name, ok: false, detail })
      continue
    }
    try {
      const res = await request(fetchFn, url, { method, headers })
      const found = problems(res, await res.text(), want)
      if (step.sendsTo) {
        const seen = await request(fetchFn, step.sendsTo, {
          method: "GET",
          headers,
        })
        const text = await seen.text()
        if (step.isHome) home = text
        found.push(...problems(seen, text, PAGE))
        const nonce = nonceOf(seen.headers.get("content-security-policy") ?? "")
        if (nonce && nonces.has(nonce))
          found.push("nonce repeats an earlier page's")
        nonces.add(nonce)
      }
      checks.push(
        found.length
          ? { name, ok: false, detail: found.join("; ") }
          : { name, ok: true }
      )
    } catch (error) {
      const raw = error instanceof Error ? error.message : String(error)
      // Never echo the token, whatever the error quotes.
      const message = healthToken ? raw.replaceAll(healthToken, "[token]") : raw
      checks.push({ name, ok: false, detail: `request failed: ${message}` })
    }
  }
  return checks
}

// The app's service worker (DN-10), with its own policy, and not the
// emergency one left in place by a deploy with DRIFTNET_SW_KILL=1 still set
// (ADR 0002, "Removing the worker").
const WORKER: Expect = {
  status: 200,
  csp: "worker",
  headers: { "Cache-Control": "public, max-age=0, must-revalidate" },
  body: (t) =>
    t.includes('"url":"/assets/')
      ? null
      : "no precache list: the emergency worker? (DRIFTNET_SW_KILL, ADR 0002)",
}

export async function workerCheck(
  fetchFn: Fetch,
  originUrl: URL
): Promise<Check> {
  const name = "GET /sw.js"
  try {
    const res = await request(fetchFn, `${originUrl.origin}/sw.js`, {
      method: "GET",
    })
    const found = problems(res, await res.text(), WORKER)
    return found.length
      ? { name, ok: false, detail: found.join("; ") }
      : { name, ok: true }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return { name, ok: false, detail: `request failed: ${message}` }
  }
}

/** The files in a worker's precache list. */
const precached = (worker: string) =>
  [...worker.matchAll(/"url":"([^"]+)"/g)].map((m) => m[1] ?? "")

/**
 * The live version is the one built here (DN-14): every other check passes
 * on the old version too, so a deploy that changed nothing would look fine.
 * By the names of the files, which change with the app's code. `built` is
 * dist/client/sw.js, which the deploy itself writes.
 */
export async function versionCheck(
  fetchFn: Fetch,
  originUrl: URL,
  built: string | null
): Promise<Check> {
  const name = "the live version is this build"
  const ours = new Set(precached(built ?? ""))
  if (ours.size === 0) {
    const detail = "no dist/client/sw.js with a file list: run it after a build"
    return { name, ok: false, detail }
  }
  try {
    const res = await request(fetchFn, `${originUrl.origin}/sw.js`, {
      method: "GET",
    })
    const live = new Set(precached(await res.text()))
    const missing = [...ours].filter((file) => !live.has(file)).length
    const extra = [...live].filter((file) => !ours.has(file)).length
    if (missing + extra === 0)
      return { name: `${name} (${ours.size} files)`, ok: true }
    const detail = `${missing} of this build's files not live, ${extra} live files not in this build: another version, or dist/ was built again since the deploy`
    return { name, ok: false, detail }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return { name, ok: false, detail: `request failed: ${message}` }
  }
}

/**
 * Every URL in the live precache list, fetched as the worker's install
 * would (DN-32): one the host doesn't serve fails every phone's update.
 * Only paths on this origin are requested; the list is the live site's
 * word, so anything else is reported, not fetched.
 */
export async function precacheCheck(
  fetchFn: Fetch,
  originUrl: URL
): Promise<Check> {
  const name = "GET every precache URL"
  const get = (path: string) =>
    request(fetchFn, `${originUrl.origin}${path}`, { method: "GET" })
  try {
    const urls = precached(await (await get("/sw.js")).text())
    if (urls.length === 0)
      return { name, ok: false, detail: "no precache list in /sw.js" }
    const failed: string[] = []
    const left = [...urls]
    // Four at a time: each is a connection of its own here, and a weak one
    // to the internet drops dozens at once.
    const worker = async () => {
      for (let url = left.shift(); url !== undefined; url = left.shift()) {
        if (!url.startsWith("/") || url.startsWith("//")) {
          failed.push(`${url} not a path here`)
          continue
        }
        const res = await get(url)
        // Only the status matters: release the body, or its connection
        // stays open until garbage collection.
        await res.body?.cancel()
        if (res.status !== 200) failed.push(`${url} ${res.status}`)
      }
    }
    await Promise.all([worker(), worker(), worker(), worker()])
    const counted = `${name} (${urls.length})`
    return failed.length
      ? { name: counted, ok: false, detail: failed.join("; ") }
      : { name: counted, ok: true }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return { name, ok: false, detail: `request failed: ${message}` }
  }
}

/** What each other answer to a made-up token means. */
const TURNSTILE_PROBLEMS = new Map([
  [401, "Turnstile lets anybody in: is TURNSTILE_SECRET_KEY the test key?"],
  [403, "refused by something other than Turnstile"],
  [429, "too many tries from here: wait a minute"],
  [500, "no key, or the test key: set TURNSTILE_SECRET_KEY to the widget's"],
])

/** Turnstile guards the password on the live app (DN-17). Without its keys
 *  nobody can sign in; the published test key says yes to a program too. A
 *  mistyped secret looks like a right one from here. */
export async function turnstileCheck(
  fetchFn: Fetch,
  { origin, hostname }: URL,
  siteKey = siteKeyFor(hostname)
): Promise<Check> {
  const name =
    "Turnstile refuses a made-up token (only a real sign-in proves the key right)"
  if (!siteKey) {
    const detail = "no site key: fill in LIVE_SITE_KEY (src/lib/turnstile.ts)"
    return { name, ok: false, detail }
  }
  try {
    const res = await request(fetchFn, `${origin}/api/auth/sign-in/email`, {
      method: "POST",
      headers: {
        origin,
        "content-type": "application/json",
        [TOKEN_HEADER]: "made-up",
      },
      body: JSON.stringify({
        email: "stranger@example.com",
        password: "nobody has this one",
      }),
    })
    const body = await res.text()
    if (res.status === 403 && body.includes('"VERIFICATION_FAILED"'))
      return { name, ok: true }
    const detail =
      TURNSTILE_PROBLEMS.get(res.status) ?? `status ${res.status}, want 403`
    return { name, ok: false, detail }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return { name, ok: false, detail: `request failed: ${message}` }
  }
}

/**
 * The origin to check: production with no arguments, or exactly
 * `--origin <http(s) URL>` (after one `--`, as `pnpm live-check -- …`
 * passes it). Anything else is null (exit 2): a misspelt flag must not run
 * the check, token and all, against production.
 */
export function parseOrigin(args: string[]): URL | null {
  const argv = args[0] === "--" ? args.slice(1) : args
  if (argv.length !== 0 && (argv.length !== 2 || argv[0] !== "--origin")) {
    return null
  }
  const given = argv[1] ?? DEFAULT_ORIGIN
  if (!URL.canParse(given)) return null
  const url = new URL(given)
  return url.protocol === "https:" || url.protocol === "http:" ? url : null
}

/** The worker of the last build on this machine. */
function builtWorker(): string | null {
  const file = "dist/client/sw.js"
  return existsSync(file) ? readFileSync(file, "utf8") : null
}

async function main(argv: string[]): Promise<number> {
  const origin = parseOrigin(argv)
  if (!origin) {
    console.error("usage: live-check [--origin <http(s) URL>]")
    return 2
  }
  // From the shell or .env; sent, never printed.
  if (!process.env.LIVE_HEALTH_TOKEN && existsSync(".env")) {
    process.loadEnvFile(".env")
  }
  const send: Fetch = (url, init) => fetch(url, init)
  const checks = [
    ...(await liveChecks(send, origin, process.env.LIVE_HEALTH_TOKEN)),
    await workerCheck(send, origin),
    await precacheCheck(send, origin),
    await versionCheck(send, origin, builtWorker()),
    await turnstileCheck(send, origin),
  ]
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
