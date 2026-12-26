// Runs before Lighthouse (package.json "lighthouse"), so the gate can't pass
// on the wrong page (DN-6 review). The target comes from lighthouserc.cjs:
// - local: the ports of the server LHCI starts must be free. When that
//   server can't start, LHCI only warns and then scores whatever answers
//   on the port (a stale preview, another app).
// - live (LIGHTHOUSE_URL): the URL must answer 200 itself. Lighthouse
//   follows redirects and scores the page it lands on (a sign-in page).
// For the local run it also leaves a session of the made-up owner: the
// config is read before the server starts, and both need it.
// Exit 0: clear. 1: a problem, printed. 2: the check could not run.
import { createRequire } from "node:module"
import { connect } from "node:net"
import { pathToFileURL } from "node:url"
import { writeTestSession } from "./lib/test-session.ts"

export type Target =
  | { kind: "local"; port: number }
  | { kind: "live"; url: string }

type Collect = { url: string[]; startServerCommand?: string }

export function targetOf(collect: Collect): Target {
  const url = collect.url[0] ?? ""
  return collect.startServerCommand
    ? { kind: "local", port: Number(new URL(url).port) }
    : { kind: "live", url }
}

/** Of every page that a local run scores. */
export const portsOf = ({ url }: Collect): number[] => [
  ...new Set(url.map((one) => Number(new URL(one).port))),
]

/**
 * A problem to print, or undefined when nothing answers on the port. No
 * timeout: a localhost connect is accepted or refused at once.
 */
export function checkPort(port: number): Promise<string | undefined> {
  return new Promise((resolve) => {
    const socket = connect({ port, host: "localhost" })
    socket.once("connect", () => {
      socket.destroy()
      resolve(
        `port ${port} is already in use: Lighthouse would score whatever ` +
          `answers there, not this build. Stop it: fuser -k -TERM ${port}/tcp`
      )
    })
    socket.once("error", () => resolve(undefined))
  })
}

export type Fetch = (url: string, init: RequestInit) => Promise<Response>

/**
 * A problem to print, or undefined when the URL answers 200 itself. Throws
 * when the site doesn't answer within timeoutMs, so a hung site stops the
 * run instead of hanging it.
 */
export async function checkLive(
  url: string,
  fetchFn: Fetch,
  timeoutMs = 10_000
): Promise<string | undefined> {
  const signal = AbortSignal.timeout(timeoutMs)
  const res = await fetchFn(url, { redirect: "manual", signal }).catch(
    (error: unknown) => {
      if (!signal.aborted) throw error
      throw new Error(`${url} did not answer within ${timeoutMs / 1000} s`)
    }
  )
  if (res.status === 200) return undefined
  const location = res.headers.get("location")
  const to = location ? ` (to ${location})` : ""
  return (
    `${url} answered ${res.status}${to}, not 200: Lighthouse would score ` +
    `another page`
  )
}

async function main(): Promise<number> {
  const require = createRequire(import.meta.url)
  const { collect } = require("../lighthouserc.cjs").ci
  const target = targetOf(collect)
  try {
    const problem =
      target.kind === "local"
        ? (await Promise.all(portsOf(collect).map(checkPort))).find(Boolean)
        : await checkLive(target.url, (url, init) => fetch(url, init))
    if (problem === undefined) {
      if (target.kind === "local") writeTestSession(".e2e/lighthouse.json")
      return 0
    }
    console.error(`lighthouse-preflight: ${problem}`)
    return 1
  } catch (error) {
    console.error(`lighthouse-preflight: cannot run: ${String(error)}`)
    return 2
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  process.exitCode = await main()
}
