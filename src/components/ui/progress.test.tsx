import { renderToString } from "react-dom/server"
import { describe, expect, test } from "vite-plus/test"
import { Progress } from "./progress"
import { Spinner } from "./spinner"

// DN-13 T7, on the server: no style attribute (the CSP, ADR 0003). Base
// UI's Progress writes the bar's width and a hidden helper as style
// attributes, so Progress is the native <progress>: its value attribute
// draws the fill.
describe("Progress renders on the server", () => {
  test("a native progress bar, its value in attributes only", () => {
    const html = renderToString(
      <Progress value={23.4} max={60} aria-valuetext="$23.40 of $60" />
    )
    expect(html).toMatch(/^<progress [^>]*value="23.4"/)
    expect(html).toContain('max="60"')
    expect(html).not.toMatch(/\sstyle=/)
  })
})

describe("Spinner renders on the server", () => {
  test("a status named Loading, no style attribute", () => {
    const html = renderToString(<Spinner />)
    expect(html).toMatch(/^<output /)
    expect(html).toContain('aria-label="Loading"')
    expect(html).not.toMatch(/\sstyle=/)
  })
})
