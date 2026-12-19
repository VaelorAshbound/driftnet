import { renderToString } from "react-dom/server"
import { describe, expect, test } from "vite-plus/test"
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "./empty"

// DN-13 T7, on the server: no style attribute (the CSP).
describe("Empty renders on the server", () => {
  test.each(["default", "icon"] as const)("media %s", (variant) => {
    const html = renderToString(
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant={variant}>•</EmptyMedia>
          <EmptyTitle>No leads yet</EmptyTitle>
          <EmptyDescription>
            They arrive after the first search.
          </EmptyDescription>
        </EmptyHeader>
        <EmptyContent>Searches run at 06:00.</EmptyContent>
      </Empty>
    )
    expect(html).toMatch(/^<div [^>]*data-slot="empty"/)
    expect(html).not.toMatch(/\sstyle=/)
  })
})
