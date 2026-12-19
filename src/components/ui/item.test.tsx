import { renderToString } from "react-dom/server"
import { describe, expect, test } from "vite-plus/test"
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemFooter,
  ItemGroup,
  ItemHeader,
  ItemMedia,
  ItemSeparator,
  ItemTitle,
} from "./item"

// DN-13 T7, on the server: no style attribute (the CSP), as a row and as
// a link row.
describe("Item renders on the server", () => {
  test("a row of parts, no style attribute", () => {
    const html = renderToString(
      <ItemGroup>
        <Item>
          <ItemHeader>Today</ItemHeader>
          <ItemMedia variant="icon">•</ItemMedia>
          <ItemContent>
            <ItemTitle>Jobs</ItemTitle>
            <ItemDescription>2 failed</ItemDescription>
          </ItemContent>
          <ItemActions>Open</ItemActions>
          <ItemFooter>Updated 14:05</ItemFooter>
        </Item>
        <ItemSeparator />
      </ItemGroup>
    )
    expect(html).toMatch(/^<div [^>]*data-slot="item-group"/)
    expect(html).not.toMatch(/\sstyle=/)
  })

  test("as a link it keeps the link", () => {
    const html = renderToString(<Item render={<a href="/more/jobs">Jobs</a>} />)
    expect(html).toMatch(/^<a href="\/more\/jobs"/)
    expect(html).not.toMatch(/\sstyle=/)
  })
})
