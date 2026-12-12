import { describe, expect, test } from "vite-plus/test"
import { approvalFromEvent } from "./approval.ts"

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
