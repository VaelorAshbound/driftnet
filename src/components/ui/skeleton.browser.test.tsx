import { useState } from "react"
import { afterEach, describe, expect, test } from "vite-plus/test"
import { page, userEvent } from "vite-plus/test/browser"
import { axeBoth, inTheme, render, slot } from "#test/browser/harness.ts"
import { Separator } from "./separator"
import { LoadingStatus, Skeleton } from "./skeleton"

// DN-13 T7: loading is drawn with skeletons and heard through one status
// line. Audit finding A9 (DN-11): an aria-busy region alone never says
// that its content arrived, so the status line stays mounted and changes
// its words, and a screen reader reads the change.
function Leads() {
  const [loaded, setLoaded] = useState(false)
  return (
    <div className="p-4">
      <section
        aria-busy={!loaded}
        className="glass flex flex-col gap-3 rounded-xl p-4"
      >
        <h2 className="text-heading">Leads</h2>
        <LoadingStatus>
          {loaded ? "Leads loaded." : "Loading leads"}
        </LoadingStatus>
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
    const probe = document.createElement("div")
    probe.className = "bg-muted"
    document.body.appendChild(probe)
    expect(style.backgroundColor).toBe(getComputedStyle(probe).backgroundColor)
    probe.remove()
  })
})
