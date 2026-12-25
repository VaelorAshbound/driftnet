import { useState } from "react"
import { afterEach, describe, expect, test } from "vite-plus/test"
import { page, userEvent } from "vite-plus/test/browser"
import {
  axeBoth,
  inTheme,
  render,
  slot,
  tokenColour,
} from "#test/browser/harness.ts"
import { LoadingSays } from "#/components/shell/loading-says"
import { Separator } from "./separator"
import { LoadingStatus, Skeleton } from "./skeleton"

// DN-13 T7: loading is drawn with skeletons and heard through one status
// line. Audit finding A9 (DN-11): an aria-busy region alone never says
// that its content arrived, so the status line stays mounted and changes
// its words, and a screen reader reads the change. It sits beside the busy
// region: some screen readers hold back changes inside one.
function Leads() {
  const [loaded, setLoaded] = useState(false)
  return (
    <div className="p-4">
      <LoadingStatus>
        {loaded ? "Leads loaded." : "Loading leads"}
      </LoadingStatus>
      <section
        aria-busy={!loaded}
        className="glass flex flex-col gap-3 rounded-xl p-4"
      >
        <h2 className="text-heading">Leads</h2>
        {loaded ? (
          <p className="text-body">Example Studio Ltd, Larkhaven</p>
        ) : (
          <>
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-4 w-32" />
          </>
        )}
        <Separator />
      </section>
      <button type="button" onClick={() => setLoaded(true)}>
        Finish loading
      </button>
    </div>
  )
}

afterEach(async () => {
  await inTheme("light")
})

describe("Loading (A9)", () => {
  test("the status line stays the same element and says the content arrived", async () => {
    const el = render(<Leads />)
    const status = page.getByRole("status").element()
    expect(status.textContent).toBe("Loading leads")
    await userEvent.click(page.getByRole("button", { name: "Finish loading" }))
    expect(page.getByRole("status").element()).toBe(status)
    expect(status.textContent).toBe("Leads loaded.")
    expect(el.querySelector("section")?.getAttribute("aria-busy")).toBe("false")
  })

  test("skeletons are hidden from screen readers", () => {
    render(<Leads />)
    const lines = document.querySelectorAll('[data-slot="skeleton"]')
    expect(lines).toHaveLength(2)
    for (const line of lines)
      expect(line.getAttribute("aria-hidden")).toBe("true")
  })

  test("axe passes while loading and once loaded, in both themes", async () => {
    const el = render(<Leads />)
    expect(await axeBoth(el)).toEqual({ light: [], dark: [] })
    await userEvent.click(page.getByRole("button", { name: "Finish loading" }))
    expect(await axeBoth(el)).toEqual({ light: [], dark: [] })
  })
})

// What a live region comes with isn't read, only what changes in it.
test("a screen that comes while loading is heard in the shell's region", async () => {
  function Shell() {
    const [isThere, setIsThere] = useState(false)
    return (
      <>
        <LoadingSays />
        <button type="button" onClick={() => setIsThere(true)}>
          Go
        </button>
        {isThere ? <Leads /> : null}
      </>
    )
  }
  const region = slot(render(<Shell />), "loading-says")
  expect([region.getAttribute("aria-live"), region.textContent]).toEqual([
    "polite",
    "",
  ])
  await userEvent.click(page.getByRole("button", { name: "Go" }))
  await expect.poll(() => region.textContent).toBe("Loading leads")
  await userEvent.click(page.getByRole("button", { name: "Finish loading" }))
  // The line itself says "Leads loaded."
  await expect.poll(() => region.textContent).toBe("")
  expect(region.isConnected).toBe(true)
})

describe("Skeleton (tokens.md: Shape, Motion)", () => {
  test("a round --muted line pulsing over 2s on the tokens' curve", () => {
    const line = slot(render(<Leads />), "skeleton")
    const style = getComputedStyle(line)
    expect(style.borderRadius).not.toBe("0px")
    expect(Number.parseFloat(style.borderRadius)).toBeGreaterThanOrEqual(
      line.getBoundingClientRect().height / 2
    )
    expect([style.animationDuration, style.animationTimingFunction]).toEqual([
      "2s",
      "cubic-bezier(0.4, 0, 0.6, 1)",
    ])
    const muted = getComputedStyle(document.documentElement)
      .getPropertyValue("--muted")
      .trim()
    expect(muted).not.toBe("")
    expect(style.backgroundColor).toBe(
      tokenColour("bg-muted", "backgroundColor")
    )
  })
})
