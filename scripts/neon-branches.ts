// Neon branch cap (CONSTRAINTS.md, "Neon branches"): every Neon project
// Driftnet uses holds at most 5 branches, the default branch included.
// `--room <n>` asks whether n more fit: CI runs it before it creates a
// preview or test branch, so the cap is checked before it is broken.
// Env: NEON_API_KEY, NEON_PROJECT_IDS (comma-separated).
// Usage: node scripts/neon-branches.ts [--room <n>]
// Exit: 0 within the cap, 1 over it, 2 could not check.
import { pathToFileURL } from "node:url"
import { z } from "zod"

export const MAX_BRANCHES = 5
// NEON_API_URL exists for the planted-violation proof against a local stub.
const API = process.env["NEON_API_URL"] ?? "https://console.neon.tech/api/v2"

const Page = z.object({
  branches: z.array(z.object({ id: z.string(), name: z.string() })),
  pagination: z.object({ next: z.string().optional() }).optional(),
})
export type BranchPage = z.infer<typeof Page>

class CannotCheck extends Error {}

/** Every branch name in a project, following the API's cursor pages. */
export async function listBranches(
  projectId: string,
  getPage: (url: string) => Promise<unknown>
): Promise<string[]> {
  const names: string[] = []
  let cursor: string | undefined
  for (let pages = 0; pages < 100; pages += 1) {
    const query = new URLSearchParams({ limit: "100" })
    if (cursor) query.set("cursor", cursor)
    const parsed = Page.safeParse(
      await getPage(
        `${API}/projects/${encodeURIComponent(projectId)}/branches?${query}`
      )
    )
    if (!parsed.success) throw new CannotCheck("unexpected Neon API response")
    names.push(...parsed.data.branches.map((b) => b.name))
    cursor = parsed.data.pagination?.next
    if (!cursor || parsed.data.branches.length === 0) return names
  }
  throw new CannotCheck("more than 100 pages of branches")
}

export function withinCap(count: number, room: number): boolean {
  return count + room <= MAX_BRANCHES
}

async function main(): Promise<number> {
  try {
    const key = process.env["NEON_API_KEY"]
    const ids = (process.env["NEON_PROJECT_IDS"] ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean)
    if (!key || ids.length === 0)
      throw new CannotCheck("NEON_API_KEY and NEON_PROJECT_IDS are required")
    const i = process.argv.indexOf("--room")
    const room = i === -1 ? 0 : Number(process.argv[i + 1])
    if (!Number.isInteger(room) || room < 0)
      throw new CannotCheck("--room needs a whole number")
    const getPage = async (url: string) => {
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${key}` },
      })
      if (!res.ok) throw new CannotCheck(`Neon API answered ${res.status}`)
      return (await res.json()) as unknown
    }
    let over = false
    for (const id of ids) {
      const names = await listBranches(id, getPage)
      const ok = withinCap(names.length, room)
      const need = room ? ` + ${room} new` : ""
      console.log(
        `neon-branches: ${id}: ${names.length}${need} of at most ${MAX_BRANCHES} (${names.join(", ")})`
      )
      if (!ok) over = true
    }
    if (over)
      console.error(
        "neon-branches: over the cap. Delete stale preview branches first."
      )
    return over ? 1 : 0
  } catch (error) {
    if (error instanceof CannotCheck) {
      console.error(`neon-branches: cannot check: ${error.message}`)
      return 2
    }
    throw error
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  process.exitCode = await main()
}
