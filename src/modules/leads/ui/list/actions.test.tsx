import { renderToString } from "react-dom/server"
import { describe, expect, test, vi } from "vite-plus/test"
import { aLead } from "#test/support/a-lead.ts"
import type { LeadRow, LeadStatus } from "../../contract.ts"
import { Actions, decision, RowNote } from "./actions.tsx"
import type { LeadsState, Note } from "./state.ts"

// DN-70: the buttons of a lead's row, and its message, without a browser.
const page = { decide: () => undefined }
const drawn = (lead: Partial<LeadRow>, offline = false) =>
  renderToString(
    <Actions page={page} state={{ offline, notes: {} }} lead={aLead(lead)} />
  )
const labels = (html: string) =>
  [...html.matchAll(/aria-label="([^"]*)"/g)].map(([, label]) => label)

describe("the buttons", () => {
  test.each<[LeadStatus, string[]]>([
    ["new", ["Save Larkhaven Bakery", "Dismiss Larkhaven Bakery"]],
    ["saved", ["Dismiss Larkhaven Bakery"]],
    ["dismissed", ["Bring back Larkhaven Bakery"]],
    ["talking", []],
    ["won", []],
  ])("of one that is %s", (status, names) => {
    expect(labels(drawn({ status }))).toEqual(names)
  })

  test("a tap decides about its own lead", () => {
    const decide = vi.fn<(leadId: string, to: LeadStatus) => void>()
    const lead = aLead()
    decision({ decide } as never, lead, "saved")()
    expect(decide).toHaveBeenCalledExactlyOnceWith(lead.leadId, "saved")
  })

  test("offline they are off, can be found, and say why", () => {
    const html = drawn({}, true)
    expect(html.match(/aria-disabled="true"/g)).toHaveLength(2)
    expect(html.match(/aria-describedby="offline-why"/g)).toHaveLength(2)
  })
})

describe("what went wrong", () => {
  const said = (kind?: Note["kind"]) => {
    const lead = aLead()
    const notes: LeadsState["notes"] = kind
      ? { [lead.leadId]: { kind, to: "saved" } }
      : {}
    return renderToString(
      <RowNote page={page} state={{ offline: false, notes }} lead={lead} />
    )
  }

  test("nothing: nothing is said", () => expect(said()).toBe(""))

  test.each<[Note["kind"], string, boolean]>([
    ["failed", "Nothing changed.", true],
    ["silent", "It may be done already.", true],
    ["changed", "This is how it is now.", false],
  ])("%s", (kind, words, canTryAgain) => {
    const html = said(kind)
    expect(html).toContain('role="alert"')
    expect(html).toContain(words)
    expect(html.includes("Try again")).toBe(canTryAgain)
  })
})
