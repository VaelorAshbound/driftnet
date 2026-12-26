import { RouterContextProvider } from "@tanstack/react-router"
import { renderToString } from "react-dom/server"
import { describe, expect, test } from "vite-plus/test"
import { aLead, NOW } from "#test/support/a-lead.ts"
import { anyRouter } from "#test/support/any-router.ts"
import type { LeadRow } from "../../contract.ts"
import { Row } from "./lead-row.tsx"

// DN-69: what a lead's row says, without a browser.
const row = (more: Partial<LeadRow> = {}, words = "") =>
  renderToString(
    <RouterContextProvider router={anyRouter()}>
      <Row lead={aLead(more)} at={NOW} words={words} />
    </RouterContextProvider>
  ).replaceAll("<!-- -->", "")

describe("a lead", () => {
  test("who, where and when, what it said, and the way to its website", () => {
    const html = row()
    expect(html).toContain("Larkhaven Bakery")
    expect(html).toContain("The map · 3 h ago")
    expect(html).toContain("Orders by phone only.")
    expect(html).toContain('href="https://larkhaven.example/"')
    expect(html).toContain('rel="noopener noreferrer"')
  })

  test("what it says opens its page", () => {
    expect(row()).toMatch(/<a[^>]* href="\/leads\/1"[^>]*><h2/)
  })

  test("a website that no browser may open is no link", () => {
    const html = row({ website: "javascript:alert(1)" })
    expect(html).not.toContain("javascript:")
    expect(html).toContain("No website yet")
  })

  test("its marks: the status, a question, and when it leaves", () => {
    const html = row({ status: "talking", hasQuestion: true })
    expect(html).toContain("Talking")
    expect(html).toContain("Same as another?")
    expect(row({ leavesAt: new Date(NOW + 1) })).toContain("Leaves in 1 day")
  })

  test("the words that were looked for are marked, and nothing else", () => {
    const html = row({}, "haven")
    expect(html).toMatch(/Lark<mark[^>]*>haven<\/mark> Bakery/)
    expect(row({}, "oak")).not.toContain("<mark")
  })
})
