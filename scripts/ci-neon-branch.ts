// A Neon branch per CI run (DN-5), in the separate driftnet-ci project,
// reached with an API key scoped to that project only.
//   create: checks the 5-branch cap, branches `ci-<run>-<attempt>` from the
//     default branch (Neon deletes it by itself after an hour, in case the
//     cleanup job never runs), writes its id to GITHUB_OUTPUT at once, counts
//     again (two runs can pass the first check together), runs our
//     migrations as the owner role (whose URL never leaves this process),
//     then masks the app role's connection URL and writes it as the step
//     output database-url, which only the test step reads.
//   delete <branch-id>: deletes it, but only a branch named ci-… that is
//     not the default branch; one that already expired is fine. Retries a
//     busy branch (423) and Neon errors (5xx).
// Env: NEON_API_KEY, NEON_PROJECT_IDS (the one CI project), and GitHub's
// GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT, GITHUB_OUTPUT.
// Prints names and ids only. Exit: 0 done, 1 refused (cap, not a CI
// branch), 2 could not run.
import { appendFileSync } from "node:fs"
import { pathToFileURL } from "node:url"
import { z } from "zod"
import { APP_ROLE, OWNER_ROLE } from "./lib/db-roles.ts"
import { migrate } from "./lib/migrate.ts"
import { MAX_BRANCHES, withinCap } from "./neon-branches.ts"

const API = "https://console.neon.tech/api/v2"
const DATABASE = "driftnet"
const LIFETIME_MS = 60 * 60 * 1000
const BRANCH_ID = /^br-[a-z0-9-]+$/
const TRIES = 4
const FIRST_WAIT_MS = 1000

export type Api = (
  method: "GET" | "POST" | "DELETE",
  path: string,
  body?: unknown
) => Promise<{ status: number; json: unknown }>

class Refused extends Error {}

const Listing = z.object({
  branches: z.array(
    z.object({ id: z.string(), name: z.string(), default: z.boolean() })
  ),
})
// The id goes into GITHUB_OUTPUT and an API path: checked like delete's.
const Created = z.object({
  branch: z.object({ id: z.string().regex(BRANCH_ID), name: z.string() }),
})
const One = z.object({
  branch: z.object({ id: z.string(), name: z.string(), default: z.boolean() }),
})
const Uri = z.object({ uri: z.string() })

/** The body of a 2xx answer; any other status is an error. */
function ok(res: { status: number; json: unknown }): unknown {
  if (res.status < 200 || res.status > 299) {
    throw new Error(`Neon API answered ${res.status}`)
  }
  return res.json
}

async function call(
  api: Api,
  method: "GET" | "POST" | "DELETE",
  path: string,
  body?: unknown
): Promise<unknown> {
  return ok(await api(method, path, body))
}

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const parsed = schema.safeParse(value)
  if (!parsed.success) throw new Error("unexpected Neon API response")
  return parsed.data
}

export function ciBranchName(runId: string, attempt: string): string {
  if (!/^\d+$/.test(runId) || !/^\d+$/.test(attempt)) {
    throw new Error("GITHUB_RUN_ID and GITHUB_RUN_ATTEMPT must be numbers")
  }
  return `ci-${runId}-${attempt}`
}

// One page is enough: the cap keeps a project far below 100 branches.
async function listing(api: Api, projectId: string) {
  const { branches } = parse(
    Listing,
    await call(api, "GET", `/projects/${projectId}/branches?limit=100`)
  )
  return branches
}

export async function createCiBranch(
  api: Api,
  projectId: string,
  name: string,
  now: Date
): Promise<{ id: string; name: string }> {
  const branches = await listing(api, projectId)
  if (!withinCap(branches.length, 1)) {
    throw new Refused(
      `${branches.length} of at most ${MAX_BRANCHES} branches: no room for one more`
    )
  }
  const parent = branches.find((b) => b.default)
  if (!parent) throw new Error("the project has no default branch")
  const expiresAt = new Date(now.getTime() + LIFETIME_MS).toISOString()
  const { branch } = parse(
    Created,
    await call(api, "POST", `/projects/${projectId}/branches`, {
      branch: { name, parent_id: parent.id, expires_at: expiresAt },
      endpoints: [{ type: "read_write" }],
    })
  )
  return branch
}

export async function connectionUri(
  api: Api,
  projectId: string,
  branchId: string,
  role = APP_ROLE
): Promise<string> {
  const query = new URLSearchParams({
    branch_id: branchId,
    database_name: DATABASE,
    role_name: role,
  })
  const { uri } = parse(
    Uri,
    await call(api, "GET", `/projects/${projectId}/connection_uri?${query}`)
  )
  const url = URL.canParse(uri) ? new URL(uri) : undefined
  if (
    !url ||
    !/^postgres(ql)?:$/.test(url.protocol) ||
    !url.password ||
    /\s/.test(uri)
  ) {
    throw new Error("unexpected connection URI")
  }
  return uri
}

/** Mask first, so no later log line can show the URL or its password. */
export function githubCommands(uri: string): {
  masks: string[]
  output: string
} {
  const password = new URL(uri).password
  const forms = [...new Set([uri, password, decodeURIComponent(password)])]
  return {
    masks: forms.map((value) => `::add-mask::${value}`),
    output: `database-url=${uri}\n`,
  }
}

export type CreateRun = {
  api: Api
  projectId: string
  name: string
  now: Date
  migrate: (url: string) => Promise<string[]>
  writeOutput: (line: string) => void
  log: (line: string) => void
}

/**
 * The order is the safety: the branch id is saved before anything else can
 * fail, so db-cleanup always finds the branch, and every form of a URL is
 * masked before the URL is used or written anywhere.
 */
export async function runCreate(run: CreateRun): Promise<void> {
  const { api, projectId, name } = run
  const branch = await createCiBranch(api, projectId, name, run.now)
  run.writeOutput(`branch-id=${branch.id}\n`)
  run.log(`ci-neon-branch: created ${branch.name} (${branch.id})`)
  const count = (await listing(api, projectId)).length
  if (count > MAX_BRANCHES) {
    throw new Refused(
      `${count} of at most ${MAX_BRANCHES} branches after creating ${branch.name} (another run raced it); db-cleanup deletes it`
    )
  }
  const ownerUri = await connectionUri(api, projectId, branch.id, OWNER_ROLE)
  for (const line of githubCommands(ownerUri).masks) run.log(line)
  const ran = (await run.migrate(ownerUri)).length
  run.log(`ci-neon-branch: ${ran} migration${ran === 1 ? "" : "s"} run`)
  const { masks, output } = githubCommands(
    await connectionUri(api, projectId, branch.id)
  )
  for (const line of masks) run.log(line)
  run.writeOutput(output)
  run.log("ci-neon-branch: database-url set (masked)")
}

type Sleep = (ms: number) => Promise<void>

const sleepFor: Sleep = (ms) =>
  new Promise((resolve) => setTimeout(resolve, ms))

// Neon answers 423 while a branch's own operations still run (a run
// cancelled right after the create), and 5xx when it has a bad moment:
// both pass. Waits 1, 2, 4 s.
async function patiently(
  send: () => ReturnType<Api>,
  sleep: Sleep
): ReturnType<Api> {
  let res = await send()
  for (let tried = 1; tried < TRIES; tried += 1) {
    if (res.status !== 423 && res.status < 500) break
    await sleep(FIRST_WAIT_MS * 2 ** (tried - 1))
    res = await send()
  }
  return res
}

export async function deleteCiBranch(
  api: Api,
  projectId: string,
  branchId: string,
  sleep: Sleep = sleepFor
): Promise<"deleted" | "gone"> {
  if (!BRANCH_ID.test(branchId)) {
    throw new Refused("not a Neon branch id")
  }
  const path = `/projects/${projectId}/branches/${branchId}`
  const found = await patiently(() => api("GET", path), sleep)
  if (found.status === 404) return "gone"
  const { branch } = parse(One, ok(found))
  if (!branch.name.startsWith("ci-") || branch.default) {
    throw new Refused(`${branch.name} is not a CI branch`)
  }
  const res = await patiently(() => api("DELETE", path), sleep)
  if (res.status === 404) return "gone"
  ok(res)
  return "deleted"
}

function need(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is required`)
  return value
}

export function ciProject(value: string | undefined): string {
  const ids = (value ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
  const [id] = ids
  if (ids.length !== 1 || !id || !/^[a-z0-9][a-z0-9-]*$/.test(id)) {
    throw new Error("NEON_PROJECT_IDS must hold the one CI project id")
  }
  return id
}

function neonApi(key: string): Api {
  return async (method, path, body) => {
    const res = await fetch(`${API}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${key}`,
        Accept: "application/json",
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
    const text = await res.text()
    let json: unknown = undefined
    try {
      json = text ? JSON.parse(text) : undefined
    } catch {
      json = undefined
    }
    return { status: res.status, json }
  }
}

async function main(argv: string[]): Promise<number> {
  try {
    const api = neonApi(need("NEON_API_KEY"))
    const project = ciProject(process.env["NEON_PROJECT_IDS"])
    if (argv[0] === "create" && argv.length === 1) {
      const outputFile = need("GITHUB_OUTPUT")
      await runCreate({
        api,
        projectId: project,
        name: ciBranchName(need("GITHUB_RUN_ID"), need("GITHUB_RUN_ATTEMPT")),
        now: new Date(),
        migrate,
        writeOutput: (line) => appendFileSync(outputFile, line),
        log: (line) => console.log(line),
      })
      return 0
    }
    if (argv[0] === "delete" && argv.length === 2) {
      const id = argv[1] ?? ""
      const outcome = await deleteCiBranch(api, project, id)
      console.log(`ci-neon-branch: ${id} ${outcome}`)
      return 0
    }
    console.error("usage: ci-neon-branch.ts create | delete <branch-id>")
    return 2
  } catch (error) {
    const message = error instanceof Error ? error.message : "unknown error"
    console.error(`ci-neon-branch: ${message}`)
    return error instanceof Refused ? 1 : 2
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  process.exitCode = await main(process.argv.slice(2))
}
