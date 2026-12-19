import { renderToString } from "react-dom/server"
import { describe, expect, test } from "vite-plus/test"
import { Alert, AlertAction, AlertDescription, AlertTitle } from "./alert"

// DN-13 T7, on the server: no style attribute (the CSP); an alert unless
// told to be polite (screens.md: the offline bar).
describe("Alert renders on the server", () => {
  test.each(["default", "destructive"] as const)("%s", (variant) => {
    const html = renderToString(
      <Alert variant={variant}>
        <AlertTitle>Leads didn't load</AlertTitle>
        <AlertDescription>The search service didn't answer.</AlertDescription>
        <AlertAction>Retry</AlertAction>
      </Alert>
    )
    expect(html).toMatch(/^<div [^>]*role="alert"/)
    expect(html).not.toMatch(/\sstyle=/)
  })

  test("as a polite status", () => {
    const html = renderToString(<Alert polite>Offline.</Alert>)
    expect(html).toMatch(/^<div [^>]*role="status"/)
    expect(html).not.toMatch(/role="alert"/)
  })
})
