// The owner's approval of a CONSTRAINTS.md change (DN-29, security review
// 2026-12-12). A PR label `floor-change-approved/DN-<n>` counts only in the
// run that adding it started: that run's head is the commit the owner
// reviewed. A later push starts a run where the label is still on the PR but
// approves nothing, so the owner re-adds it (remove, then add) after
// reviewing the new commit. It binds an approval to a commit, not to a
// person: on one GitHub account the owner and their agent look the same.
import { readFileSync } from "node:fs"
import { pathToFileURL } from "node:url"

const APPROVAL = /^floor-change-approved\/(DN-\d+)$/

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
    event.action === "labeled" ? APPROVAL.exec(event.label?.name ?? "") : null
  if (added) return { id: added[1], sha, stale: false }
  const present = (event.pull_request?.labels ?? []).some((l) =>
    APPROVAL.test(l.name ?? "")
  )
  return { id: undefined, sha, stale: present }
}

// CI: `node scripts/lib/approval.ts "$GITHUB_EVENT_PATH"` prints the id, or
// nothing, and warns about a stale label.
if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const path = process.argv[2]
  const event = path ? JSON.parse(readFileSync(path, "utf8")) : {}
  const { id, sha, stale } = approvalFromEvent(event)
  if (stale)
    console.error(
      `::warning::The floor-change approval was given for an older commit. Review ${sha ?? "the new head"}, then remove and re-add the label.`
    )
  if (id) console.log(id)
}
