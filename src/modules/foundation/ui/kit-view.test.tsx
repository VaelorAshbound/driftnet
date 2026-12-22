import { renderToString } from "react-dom/server"
import { describe, expect, test } from "vite-plus/test"
import { KitView } from "./kit-view"

// DN-13: the /dev/kit view. The page itself runs in a real browser
// (test/browser/kit.browser.test.tsx).
function html(props: Partial<Parameters<typeof KitView>[0]> = {}) {
  return renderToString(
    <KitView
      theme="system"
      onTheme={() => undefined}
      themeRefused={false}
      solid={false}
      onSolid={() => undefined}
      codeError={undefined}
      codeAccepted={false}
      codeAttempt={0}
      onCode={() => undefined}
      leadsLoading={false}
      leadsStatus=""
      onLoadLeads={() => undefined}
      onRemoveOffer={() => undefined}
      {...props}
    />
  )
}

describe("KitView", () => {
  test("while leads load: skeleton rows, busy, and the status says so", () => {
    const page = html({ leadsLoading: true, leadsStatus: "Loading leads" })
    expect({
      busy: page.includes('id="kit-leads" aria-busy="true"'),
      skeletons: page.match(/data-slot="skeleton"/g)?.length,
      rows: page.includes("Jordan Sample"),
      status: page.includes(">Loading leads<"),
    }).toEqual({ busy: true, skeletons: 4, rows: false, status: true })
  })

  test("every id is used once, and every reference finds one", () => {
    const page = html({ codeError: "Enter all 6 digits.", themeRefused: true })
    const all = (attribute: string) =>
      [...page.matchAll(new RegExp(`\\s${attribute}="([^"]+)"`, "g"))].flatMap(
        (match) => (match[1] ?? "").split(" ")
      )
    const ids = all("id")
    expect(new Set(ids).size).toBe(ids.length)
    const references = [...all("for"), ...all("aria-describedby")]
    expect(references.length).toBeGreaterThan(20)
    expect(references.filter((id) => !ids.includes(id))).toEqual([])
  })

  test("no style attribute (the CSP blocks it)", () => {
    expect(html()).not.toMatch(/\sstyle=/)
  })

  test("says so when the browser refuses to keep the theme", () => {
    const refused = "let the page save a theme"
    expect([
      html().includes(refused),
      html({ themeRefused: true }).includes(refused),
    ]).toEqual([false, true])
  })

  test("says so when the code is right", () => {
    expect(html({ codeAccepted: true })).toContain("Code accepted.</output>")
  })
})
