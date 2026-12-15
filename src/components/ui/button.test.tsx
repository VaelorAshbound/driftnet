import { renderToString } from "react-dom/server"
import { describe, expect, test } from "vite-plus/test"
import { Button } from "./button"

// DN-13 plan: the CSP has no 'unsafe-inline' for styles, so a component
// that writes a style attribute breaks in production. Server-rendered once
// per variant and size.
const VARIANTS = [
  "default",
  "secondary",
  "outline",
  "ghost",
  "destructive",
  "link",
] as const
const SIZES = ["default", "sm", "icon", "icon-sm"] as const

describe("Button renders on the server", () => {
  test.each(VARIANTS.flatMap((v) => SIZES.map((s) => [v, s] as const)))(
    "%s %s: a button, no style attribute",
    (variant, size) => {
      const html = renderToString(
        <Button variant={variant} size={size}>
          Send draft
        </Button>
      )
      expect(html).toMatch(/^<button type="button"/)
      expect(html).not.toMatch(/\sstyle=/)
    }
  )
})
