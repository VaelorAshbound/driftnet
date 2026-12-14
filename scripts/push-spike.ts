// Asks the live Worker to send the DN-9 test push (POST /api/spike/push).
//
//   pnpm push:spike [--origin <URL>] [--subscription <file>]
//
// The subscription comes from the phone's /spike/push page ("Share"), saved
// as private/push-subscription.json (git-ignored) by default. The token is
// PUSH_SPIKE_TOKEN from the shell or .env (the Worker secret of that name),
// sent only to production over https or to this machine (live-check's rule),
// never printed. Prints the Worker's answer: status codes only, no
// endpoint and no keys.
import { existsSync, readFileSync } from "node:fs"
import { pathToFileURL } from "node:url"
import { DEFAULT_ORIGIN, mayCarryToken, type Fetch } from "./live-check.ts"

export const DEFAULT_SUBSCRIPTION = "private/push-subscription.json"

export type Args = { origin: URL; subscription: string }

export function parseArgs(args: string[]): Args | null {
  const argv = args[0] === "--" ? args.slice(1) : args
  const out = { origin: DEFAULT_ORIGIN, subscription: DEFAULT_SUBSCRIPTION }
  for (let i = 0; i < argv.length; i += 2) {
    const value = argv[i + 1]
    if (value === undefined) return null
    if (argv[i] === "--origin") out.origin = value
    else if (argv[i] === "--subscription") out.subscription = value
    else return null
  }
  if (!URL.canParse(out.origin)) return null
  return { origin: new URL(out.origin), subscription: out.subscription }
}

/** Sends the request; returns the lines to print and the exit code. */
export async function pushSpike(
  send: Fetch,
  origin: URL,
  token: string | undefined,
  subscriptionText: string
): Promise<{ code: number; lines: string[] }> {
  if (!mayCarryToken(origin)) {
    return { code: 2, lines: [`refusing to send the token to ${origin.host}`] }
  }
  if (!token) return { code: 2, lines: ["PUSH_SPIKE_TOKEN not set"] }
  let subscription: unknown
  try {
    subscription = JSON.parse(subscriptionText)
  } catch {
    return { code: 2, lines: ["the subscription file is not JSON"] }
  }
  let res: Response
  try {
    res = await send(new URL("/api/spike/push", origin).href, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-push-spike-token": token,
      },
      body: JSON.stringify({ subscription }),
      // A redirect would carry the token header to its target: a 3xx is
      // reported as a failure instead.
      redirect: "manual",
      signal: AbortSignal.timeout(15_000),
    })
  } catch (error) {
    const message = error instanceof Error ? error.name : "unknown error"
    return { code: 1, lines: [`request failed: ${message}`] }
  }
  const answer = await res.json().catch(() => null)
  const lines = [`HTTP ${res.status}: ${JSON.stringify(answer)}`]
  if (res.status === 404) lines.push("404: wrong or missing PUSH_SPIKE_TOKEN?")
  return { code: res.ok ? 0 : 1, lines }
}

async function main(argv: string[]): Promise<number> {
  const args = parseArgs(argv)
  if (!args) {
    console.error("usage: push:spike [--origin <URL>] [--subscription <file>]")
    return 2
  }
  if (!existsSync(args.subscription)) {
    console.error(`no subscription file at ${args.subscription}`)
    return 2
  }
  // From the shell or .env; sent, never printed.
  if (!process.env.PUSH_SPIKE_TOKEN && existsSync(".env")) {
    process.loadEnvFile(".env")
  }
  const { code, lines } = await pushSpike(
    (url, init) => fetch(url, init),
    args.origin,
    process.env.PUSH_SPIKE_TOKEN,
    readFileSync(args.subscription, "utf8")
  )
  for (const line of lines) console.log(line)
  return code
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  process.exitCode = await main(process.argv.slice(2))
}
