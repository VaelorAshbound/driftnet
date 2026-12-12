// A Neon branch per CI run (DN-5), in the separate driftnet-ci project,
// reached with an API key scoped to that project only.
//   create: checks the 5-branch cap, branches `ci-<run>-<attempt>` from the
//     default branch (Neon deletes it by itself after an hour, in case the
//     cleanup job never runs), writes its id to GITHUB_OUTPUT at once, then
//     masks the app role's connection URL and hands it to the next steps as
//     TEST_DATABASE_URL (GITHUB_ENV).
//   delete <branch-id>: deletes it, but only a branch named ci-… that is
//     not the default branch; one that already expired is fine.
// Env: NEON_API_KEY, NEON_PROJECT_IDS (the one CI project), and GitHub's
// GITHUB_RUN_ID, GITHUB_RUN_ATTEMPT, GITHUB_OUTPUT, GITHUB_ENV.
// Prints names and ids only. Exit: 0 done, 1 refused (cap, not a CI
// branch), 2 could not run.
import { appendFileSync } from "node:fs"
import { pathToFileURL } from "node:url"
import { z } from "zod"
import { MAX_BRANCHES, withinCap } from "./neon-branches.ts"

const API = "https://console.neon.tech/api/v2"
const DATABASE = "driftnet"
const ROLE = "app"
const LIFETIME_MS = 60 * 60 * 1000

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
const Created = z.object({
  branch: z.object({ id: z.string(), name: z.string() }),
})
const One = z.object({
  branch: z.object({ id: z.string(), name: z.string(), default: z.boolean() }),
})
const Uri = z.object({ uri: z.string() })

async function call(
  api: Api,
  method: "GET" | "POST" | "DELETE",
  path: string,
  body?: unknown
): Promise<unknown> {
  const res = await api(method, path, body)
  if (res.status < 200 || res.status > 299) {
    throw new Error(`Neon API answered ${res.status}`)
  }
  return res.json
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

export async function createCiBranch(
  api: Api,
  projectId: string,
  name: string,
  now: Date
): Promise<{ id: string; name: string }> {
  const { branches } = parse(
    Listing,
    await call(api, "GET", `/projects/${projectId}/branches?limit=100`)
  )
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
  branchId: string
): Promise<string> {
  const query = new URLSearchParams({
    branch_id: branchId,
    database_name: DATABASE,
    role_name: ROLE,
  })
  const { uri } = parse(
    Uri,
    await call(api, "GET", `/projects/${projectId}/connection_uri?${query}`)
  )
  let url: URL | undefined
  try {
    url = new URL(uri)
  } catch {
    url = undefined
  }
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
export function githubCommands(uri: string): { masks: string[]; env: string } {
  const password = new URL(uri).password
  const forms = [...new Set([uri, password, decodeURIComponent(password)])]
  return {
    masks: forms.map((value) => `::add-mask::${value}`),
    env: `TEST_DATABASE_URL=${uri}\n`,
  }
}

export async function deleteCiBranch(
  api: Api,
  projectId: string,
  branchId: string
): Promise<"deleted" | "gone"> {
  if (!/^br-[a-z0-9-]+$/.test(branchId)) {
    throw new Refused("not a Neon branch id")
  }
  const path = `/projects/${projectId}/branches/${branchId}`
  const found = await api("GET", path)
  if (found.status === 404) return "gone"
  if (found.status < 200 || found.status > 299) {
    throw new Error(`Neon API answered ${found.status}`)
  }
  const { branch } = parse(One, found.json)
  if (!branch.name.startsWith("ci-") || branch.default) {
    throw new Refused(`${branch.name} is not a CI branch`)
  }
  const res = await api("DELETE", path)
  if (res.status === 404) return "gone"
  if (res.status < 200 || res.status > 299) {
    throw new Error(`Neon API answered ${res.status}`)
  }
  return "deleted"
}

function need(name: string): string {
  const value = process.env[name]
  if (!value) throw new Error(`${name} is required`)
  return value
}

function ciProject(): string {
  const ids = need("NEON_PROJECT_IDS")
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
    const project = ciProject()
    if (argv[0] === "create" && argv.length === 1) {
      const name = ciBranchName(
        need("GITHUB_RUN_ID"),
        need("GITHUB_RUN_ATTEMPT")
      )
      const branch = await createCiBranch(api, project, name, new Date())
      appendFileSync(need("GITHUB_OUTPUT"), `branch-id=${branch.id}\n`)
      console.log(`ci-neon-branch: created ${branch.name} (${branch.id})`)
      const { masks, env } = githubCommands(
        await connectionUri(api, project, branch.id)
      )
      for (const line of masks) console.log(line)
      appendFileSync(need("GITHUB_ENV"), env)
      console.log("ci-neon-branch: TEST_DATABASE_URL set (masked)")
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
