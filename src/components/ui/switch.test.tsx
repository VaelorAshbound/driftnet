import { renderToString } from "react-dom/server"
import { describe, expect, test } from "vite-plus/test"
import { Switch } from "./switch"

// DN-13 plan: no style attribute in server HTML (the CSP blocks it), and the
// switch is the native checkbox (ADR 0003).
describe("Switch renders on the server", () => {
  test("a checkbox with the switch attribute and role, no style", () => {
    const html = renderToString(<Switch aria-label="Push" defaultChecked />)
    expect(html).toMatch(/^<input type="checkbox" role="switch" switch=""/)
    expect(html).toContain('data-slot="switch"')
    expect(html).not.toMatch(/\sstyle=/)
  })

  test("a caller's class joins the switch's own", () => {
    const html = renderToString(<Switch aria-label="Push" className="mt-2" />)
    expect(html).toMatch(/class="[^"]*rounded-full[^"]*mt-2"/)
  })
})
