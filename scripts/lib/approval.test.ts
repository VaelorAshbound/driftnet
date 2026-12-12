import { describe, expect, test } from "vite-plus/test"
import { approvalFromEvent, approvalFromMergedPulls } from "./approval.ts"

const event = (action: string, added?: string, labels: string[] = []) => ({
  action,
  ...(added ? { label: { name: added } } : {}),
  pull_request: {
    head: { sha: "abc123" },
    labels: labels.map((name) => ({ name })),
  },
})
const LABEL = "floor-change-approved/DN-29"

describe("approvalFromEvent: an approval is bound to the commit it was given on", () => {
  test("the run started by adding the label approves that head", () => {
    expect(approvalFromEvent(event("labeled", LABEL, [LABEL]))).toEqual({
      id: "DN-29",
      sha: "abc123",
      stale: false,
    })
  })

  test("a push after the label doesn't carry the approval over", () => {
    expect(approvalFromEvent(event("synchronize", undefined, [LABEL]))).toEqual(
      { id: undefined, sha: "abc123", stale: true }
    )
  })

  test("adding another label doesn't renew an old approval", () => {
    expect(
      approvalFromEvent(
        event("labeled", "dependencies", [LABEL, "dependencies"])
      )
    ).toEqual({ id: undefined, sha: "abc123", stale: true })
  })

  test("labels that only look like approvals don't count", () => {
    for (const name of ["floor-change-approved/DN-", "floor-change-approved/x"])
      expect(approvalFromEvent(event("labeled", name, [name])).id).toBe(
        undefined
      )
  })

  test("no label, or a push to main, approves nothing", () => {
    expect(approvalFromEvent(event("opened"))).toEqual({
      id: undefined,
      sha: "abc123",
      stale: false,
    })
    expect(approvalFromEvent({})).toEqual({
      id: undefined,
      sha: undefined,
      stale: false,
    })
  })
})

describe("approvalFromMergedPulls: a push to main carries its merged PR's approval", () => {
  const LABEL = "floor-change-approved/DN-29"
  const pull = (sha: string | null, labels: string[], merged = true) => ({
    merge_commit_sha: sha,
    merged_at: merged ? "2026-12-12T15:00:00Z" : null,
    labels: labels.map((name) => ({ name })),
  })

  test("the PR merged as this commit, labelled, approves it", () => {
    expect(approvalFromMergedPulls([pull("m1", [LABEL])], "m1")).toBe("DN-29")
  })

  test("a PR without the label approves nothing", () => {
    expect(approvalFromMergedPulls([pull("m1", ["docs"])], "m1")).toBe(
      undefined
    )
  })

  test("a PR merged as another commit, or not merged, approves nothing", () => {
    expect(approvalFromMergedPulls([pull("other", [LABEL])], "m1")).toBe(
      undefined
    )
    expect(approvalFromMergedPulls([pull("m1", [LABEL], false)], "m1")).toBe(
      undefined
    )
  })

  test("no PRs, or not a list, approves nothing", () => {
    expect(approvalFromMergedPulls([], "m1")).toBe(undefined)
    expect(approvalFromMergedPulls({ message: "Not Found" }, "m1")).toBe(
      undefined
    )
  })
})
