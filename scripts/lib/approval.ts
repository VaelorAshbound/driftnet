// The owner's approval of a CONSTRAINTS.md change (DN-29, security review
// 2026-12-12). A PR label `floor-change-approved/DN-<n>` counts only in the
// run that adding it started: that run's head is the commit the owner
// reviewed. A later push starts a run where the label is still on the PR but
// approves nothing, so the owner re-adds it (remove, then add) after
// reviewing the new commit. It binds an approval to a commit, not to a
// person: on one GitHub account the owner and their agent look the same.
//
// The push to main that merging makes has no label of its own, so it carries
// the approval of the PR merged as that commit. That PR could only merge with
// its required check green, which an unapproved loosening can't be.
import { readFileSync } from "node:fs"
import { pathToFileURL } from "node:url"

const APPROVAL = /^floor-change-approved\/(DN-\d+)$/

/** The task id an approval label names, or undefined for any other label. */
const approvalId = (label: string | undefined) =>
  APPROVAL.exec(label ?? "")?.[1]

type PullRequestEvent = {
  action?: string
  label?: { name?: string }
  pull_request?: { head?: { sha?: string }; labels?: { name?: string }[] }
}

export type Approval = {
  /** The approved task id, or undefined. */
  id: string | undefined
  /** The head commit of this run. */
  sha: string | undefined
  /** An approval label is on the PR but was given for an older commit. */
  stale: boolean
}

export function approvalFromEvent(event: PullRequestEvent): Approval {
  const sha = event.pull_request?.head?.sha
  const added =
    event.action === "labeled" ? approvalId(event.label?.name) : undefined
  if (added) return { id: added, sha, stale: false }
  const stale = (event.pull_request?.labels ?? []).some((l) =>
    approvalId(l.name)
  )
  return { id: undefined, sha, stale }
}

type MergedPull = {
  merge_commit_sha?: string | null
  merged_at?: string | null
  labels?: { name?: string }[]
}

/**
 * The approval a push to main carries: from the PR merged as `sha`, given
 * the response of GET /repos/{repo}/commits/{sha}/pulls.
 */
export function approvalFromMergedPulls(
  pulls: unknown,
  sha: string
): string | undefined {
  if (!Array.isArray(pulls)) return undefined
  return (pulls as MergedPull[])
    .filter((pull) => pull.merged_at && pull.merge_commit_sha === sha)
    .flatMap((pull) => pull.labels ?? [])
    .map((label) => approvalId(label.name))
    .find((id) => id !== undefined)
}

const readJson = (path: string | undefined): unknown =>
  path ? JSON.parse(readFileSync(path, "utf8")) : {}

// CI, on a pull request: `node scripts/lib/approval.ts "$GITHUB_EVENT_PATH"`.
// On a push: `node scripts/lib/approval.ts --merged pulls.json "$SHA"`.
// Prints the approved id, or nothing; warns about a stale label.
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [first, second, third] = process.argv.slice(2)
  if (first === "--merged") {
    const id = approvalFromMergedPulls(readJson(second), third ?? "")
    if (id) console.log(id)
  } else {
    const { id, sha, stale } = approvalFromEvent(
      readJson(first) as PullRequestEvent
    )
    if (stale)
      console.error(
        `::warning::The floor-change approval was given for an older commit. Review ${sha ?? "the new head"}, then remove and re-add the label.`
      )
    if (id) console.log(id)
  }
}
