import { renderToString } from "react-dom/server"
import { describe, expect, test } from "vite-plus/test"
import { Separator } from "./separator"
import { LoadingStatus, Skeleton } from "./skeleton"

// DN-13 T7, on the server: no style attribute (the CSP), and the parts a
// screen reader must or must not hear.
describe("Skeleton renders on the server", () => {
  test("hidden from screen readers, a round line by default", () => {
    const html = renderToString(<Skeleton className="h-4 w-32" />)
    expect(html).toMatch(/^<div [^>]*aria-hidden="true"/)
    expect(html).toContain("rounded-full")
    expect(html).not.toMatch(/\sstyle=/)
  })

  test("LoadingStatus is a polite status, there from the first paint", () => {
    const html = renderToString(<LoadingStatus>Loading leads</LoadingStatus>)
    expect(html).toMatch(/^<output /)
    expect(html).toContain("sr-only")
    expect(html).toContain("Loading leads")
    expect(html).not.toMatch(/\sstyle=/)
  })
})

describe("Separator renders on the server", () => {
  test.each(["horizontal", "vertical"] as const)("%s", (orientation) => {
    const html = renderToString(<Separator orientation={orientation} />)
    expect(html).toContain('role="separator"')
    expect(html).not.toMatch(/\sstyle=/)
  })
})
