import { renderToString } from "react-dom/server"
import { describe, expect, test } from "vite-plus/test"
import { SegmentedControl, SegmentedControlItem } from "./segmented-control"

// DN-13 T9: the theme switch (Auto · Day · Night) and later Settings
// (DN-22). Native radios, so the server HTML is the control: no script to
// choose, no style attribute (the CSP blocks it).
function html() {
  return renderToString(
    <SegmentedControl className="mt-2">
      <SegmentedControlItem name="theme" value="system" defaultChecked>
        Auto
      </SegmentedControlItem>
      <SegmentedControlItem name="theme" value="light">
        Day
      </SegmentedControlItem>
    </SegmentedControl>
  )
}

describe("SegmentedControl renders on the server", () => {
  test("a radio inside each label, the chosen one checked, no style", () => {
    const page = html()
    expect(page.match(/<label[^>]*><input type="radio"/g)).toHaveLength(2)
    expect(page).toMatch(/<input[^>]*checked=""[^>]*value="system"/)
    expect(page).not.toMatch(/\sstyle=/)
  })

  test("a caller's class joins the control's own", () => {
    expect(html()).toMatch(
      /data-slot="segmented-control" class="[^"]*rounded-full[^"]*mt-2"/
    )
  })
})
