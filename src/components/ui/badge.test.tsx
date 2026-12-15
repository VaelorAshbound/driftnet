import { renderToString } from "react-dom/server"
import { describe, expect, test } from "vite-plus/test"
import { Badge } from "./badge"

// DN-13 plan: no style attribute (the CSP), as a span and as a link.
const VARIANTS = [
  "default",
  "secondary",
  "outline",
  "ghost",
  "destructive",
  "link",
] as const

describe("Badge renders on the server", () => {
  test.each(VARIANTS)("%s: a span, no style attribute", (variant) => {
    const html = renderToString(<Badge variant={variant}>Coming</Badge>)
    expect(html).toMatch(/^<span /)
    expect(html).not.toMatch(/\sstyle=/)
  })

  test("as a link it keeps the link", () => {
    const html = renderToString(
      <Badge
        render={({ children, ...props }) => (
          <a href="/leads" {...props}>
            {children}
          </a>
        )}
      >
        Due
      </Badge>
    )
    expect(html).toMatch(/^<a href="\/leads"/)
    expect(html).not.toMatch(/\sstyle=/)
  })
})
