import { describe, expect, test } from "vite-plus/test"
import { render } from "#test/browser/harness.ts"
import { Separator } from "./separator"

// DN-13 T9: a hairline between rows (screens.md, More). Base UI marks the
// orientation as data-orientation="horizontal"; shadcn's classes waited
// for a bare data-horizontal, so the line was 0px tall and never drawn.
describe("Separator", () => {
  test("across: a 1px line the full width", () => {
    const box = render(
      <div className="flex w-72 flex-col">
        <Separator />
      </div>
    )
      .querySelector("[data-slot=separator]")
      ?.getBoundingClientRect()
    expect([box?.height, box?.width]).toEqual([1, 288])
  })

  test("upright: a 1px line the full height", () => {
    const box = render(
      <div className="flex h-10">
        <Separator orientation="vertical" />
      </div>
    )
      .querySelector("[data-slot=separator]")
      ?.getBoundingClientRect()
    expect([box?.width, box?.height]).toEqual([1, 40])
  })
})
