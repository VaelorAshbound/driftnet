// Is the emergency switch still connected (DN-33, ADR 0002 "Removing the
// worker")? Run it before an emergency deploy: `pnpm emergency-check`. It
// builds the app with DRIFTNET_SW_KILL=1 and asks the built Worker, then the
// same for a normal build, which is what it leaves in dist/. The unit tests
// can't see this chain: environment → vite.config.ts → src/server.ts.
// Exit 0: connected. 1: a problem, printed. 2: the check could not run.
import { type ChildProcess, spawn, spawnSync } from "node:child_process"
import { once } from "node:events"
import { mkdirSync, openSync } from "node:fs"
import { setTimeout as wait } from "node:timers/promises"
import { pathToFileURL } from "node:url"

const PORT = 4340
const FOLDER = ".e2e/emergency"
const CLEARS = '"cache", "storage"'
/** One the visitor is sent away from, and one they get. */
const PAGES = ["/", "/sign-in"]
const NOT_PAGES = ["/api/health", "/sw.js"]

type Fetch = (url: string, init: RequestInit) => Promise<Response>

/** What is wrong with the app at `origin`, for that kind of build. */
export async function problemsAt(
  origin: string,
  isEmergency: boolean,
  fetchFn: Fetch = fetch
): Promise<string[]> {
  const ask = (path: string) =>
    fetchFn(`${origin}${path}`, { redirect: "manual" })
  const problems: string[] = []
  for (const path of [...PAGES, ...NOT_PAGES]) {
    const { headers, status } = await ask(path)
    if (status >= 400) problems.push(`${path}: answers ${status}`)
    const is = headers.get("clear-site-data")
    const should = isEmergency && PAGES.includes(path) ? CLEARS : null
    if (is !== should)
      problems.push(`${path}: Clear-Site-Data is ${is}, not ${should}`)
  }
  const [worker = "", kill = ""] = await Promise.all(
    ["/sw.js", "/sw-kill.js"].map(async (path) => {
      const answer = await ask(path)
      if (!answer.ok && !NOT_PAGES.includes(path))
        problems.push(`${path}: answers ${answer.status}`)
      return answer.text()
    })
  )
  if ((worker === kill) !== isEmergency)
    problems.push(`/sw.js is ${isEmergency ? "not " : ""}the emergency worker`)
  return problems
}

function build(isEmergency: boolean) {
  const { DRIFTNET_SW_KILL: _, ...env } = process.env
  const { status } = spawnSync("vp", ["build"], {
    stdio: ["ignore", "ignore", "inherit"],
    env: isEmergency ? { ...env, DRIFTNET_SW_KILL: "1" } : env,
  })
  if (status !== 0) throw new Error(`vp build ended with ${status}`)
}

const isOver = ({ exitCode, signalCode }: ChildProcess) =>
  exitCode !== null || signalCode !== null

/** With all it started (Vite, workerd), which would keep the port. */
async function stop(server: ChildProcess | undefined) {
  if (!server?.pid || isOver(server)) return
  const ended = once(server, "exit")
  process.kill(-server.pid, "SIGTERM")
  await ended
}

/** The app that runs now. Not in our group: Ctrl-C doesn't reach it. */
let server: ChildProcess | undefined

async function problemsOfBuild(isEmergency: boolean): Promise<string[]> {
  build(isEmergency)
  const origin = `http://localhost:${PORT}`
  const answers = () =>
    fetch(`${origin}/api/health`).then(
      () => true,
      () => false
    )
  if (await answers()) throw new Error(`port ${PORT} is already in use`)
  mkdirSync(FOLDER, { recursive: true })
  const log = openSync(`${FOLDER}/server.log`, "w")
  server = spawn("node", ["scripts/e2e-server.ts", String(PORT)], {
    stdio: ["ignore", log, log],
    env: { ...process.env, E2E_DIR: FOLDER },
    detached: true,
  })
  try {
    for (let tries = 0; !(await answers()); tries += 1) {
      if (tries === 100 || isOver(server))
        throw new Error(`the app doesn't start: ${FOLDER}/server.log`)
      await wait(500)
    }
    return await problemsAt(origin, isEmergency)
  } finally {
    await stop(server)
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  let failed = false
  // Interrupted, it still makes the normal build: dist/ may not keep the
  // emergency one.
  for (const signal of ["SIGINT", "SIGTERM"] as const)
    process.on(signal, () => {
      failed = true
      console.error("stopping: first the normal build")
      void stop(server)
    })
  // The normal one last, whatever happened to the first.
  for (const isEmergency of [true, false]) {
    const name = isEmergency ? "emergency build" : "normal build"
    try {
      const problems = await problemsOfBuild(isEmergency)
      for (const problem of problems) console.error(`${name}: ${problem}`)
      if (problems.length === 0) console.log(`${name}: ok`)
      else process.exitCode ??= 1
    } catch (error) {
      failed = true
      console.error(`${name}: ${String(error)}`)
      if (!isEmergency)
        console.error("dist/ may hold the emergency build: run vp build")
    }
  }
  if (failed) process.exitCode = 2
}
