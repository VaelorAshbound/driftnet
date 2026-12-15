import { renderToString } from "react-dom/server"
import { describe, expect, test } from "vite-plus/test"
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "./card"

// DN-13 plan: no style attribute (the CSP). Every part keeps its data-slot,
// which the browser tests and the parts' own selectors read.
describe("Card renders on the server", () => {
  test.each(["default", "sm"] as const)(
    "%s: every part, no style attribute",
    (size) => {
      const html = renderToString(
        <Card size={size}>
          <CardHeader>
            <CardTitle>Example Studio Ltd</CardTitle>
            <CardDescription>Larkhaven</CardDescription>
            <CardAction>New</CardAction>
          </CardHeader>
          <CardContent>Jordan Sample replied.</CardContent>
          <CardFooter>Score 82</CardFooter>
        </Card>
      )
      expect(html).not.toMatch(/\sstyle=/)
      expect(html).toContain(`data-size="${size}"`)
      for (const part of [
        "card",
        "card-header",
        "card-title",
        "card-description",
        "card-action",
        "card-content",
        "card-footer",
      ])
        expect(html).toContain(`data-slot="${part}"`)
    }
  )

  test("a caller's class joins the glass, not replaces it", () => {
    const html = renderToString(<Card className="mt-4" />)
    expect(html).toMatch(/class="[^"]*\bglass\b[^"]*\bmt-4\b/)
  })
})
