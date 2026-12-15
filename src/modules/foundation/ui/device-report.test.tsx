import { renderToString } from "react-dom/server"
import { describe, expect, test } from "vite-plus/test"
import { readMetrics, type MetricsEnv } from "./device-metrics.ts"
import { DeviceReport } from "./device-report.tsx"

// DN-7: the /dev/device page's view. It shows each orientation, the refresh
// rate and the JSON the owner copies back.
const env: MetricsEnv = {
  screen: {
    width: 412,
    height: 915,
    availWidth: 412,
    availHeight: 915,
    orientation: { type: "portrait-primary", angle: 0 },
  },
  innerWidth: 412,
  innerHeight: 803,
  devicePixelRatio: 3.5,
  visualViewport: { width: 412, height: 803, scale: 1 },
  clientWidth: 412,
  clientHeight: 803,
  maxTouchPoints: 10,
  matches: (q) => q === "(pointer: coarse)",
  probe: (_p, v) => (v === "env(safe-area-inset-bottom)" ? 16 : 0),
}
const portrait = readMetrics(env)

function html(props: Partial<Parameters<typeof DeviceReport>[0]> = {}) {
  return renderToString(
    <DeviceReport
      readings={{ portrait }}
      refresh={null}
      json='{"ok":true}'
      canCopy={false}
      copied={false}
      copyFailed={false}
      onCopy={() => undefined}
      {...props}
    />
  )
}

// DN-13 T5: its text sat straight on the wallpaper (4.7:1 at night on a
// phone, tokens.md rule 4 asks for a surface): it is a glass Card now.
test("the report sits on a glass card, inside the page's main", () => {
  expect(html()).toMatch(
    /^<main[^>]*><div data-slot="card"[^>]*class="[^"]*\bglass\b[^"]*"[^>]*><div data-slot="card-content"[^>]*><h1>Device diagnostics<\/h1>/
  )
})

describe("DeviceReport", () => {
  test("a page with a heading, the measured orientation and the other to do", () => {
    const page = html()
    expect(page).toContain("<main>")
    expect(page).toContain("<h1>Device diagnostics</h1>")
    expect(page).toContain("Portrait")
    expect(page).toContain("412 × 915")
    expect(page).toContain("3.5")
    expect(page).toContain("0 / 0 / 16 / 0")
    expect(page).toContain("coarse")
    expect(page).toContain("Rotate the phone to measure landscape.")
  })

  // DN-34: the page runs in production since DN-32 and sends nothing.
  test("says the readings stay on the phone, not that it is dev only", () => {
    const page = html()
    expect(page).not.toContain("Dev only")
    expect(page).toContain(
      "These readings stay on this phone until you copy them."
    )
  })

  test("a reading without visualViewport or the orientation API", () => {
    const landscape = readMetrics({
      ...env,
      screen: { width: 915, height: 412, availWidth: 915, availHeight: 412 },
      visualViewport: null,
      matches: (q) =>
        q === "(hover: hover)" || q === "(prefers-reduced-motion: reduce)",
    })
    const page = html({ readings: { landscape } })
    expect(page).toContain("not available")
    expect(page).toContain("<dd>landscape</dd>")
    expect(page).toContain("none / hover")
    expect(page).toContain("light / reduce")
    expect(page).toContain("Rotate the phone to measure portrait.")
  })

  test("the refresh rate once measured, and while measuring", () => {
    expect(html()).toContain("Measuring…")
    expect(
      html({ refresh: { medianHz: 120, peakHz: 120, frames: 90 } })
    ).toContain("120 Hz median, 120 Hz peak (90 frames)")
  })

  test("the JSON to copy, in a labelled read-only box", () => {
    const page = html()
    expect(page).toMatch(/<label for="device-report">/)
    expect(page).toMatch(/<textarea[^>]*id="device-report"[^>]*readonly/i)
    expect(page).toContain("{&quot;ok&quot;:true}")
  })

  test("a copy button only where the clipboard works, and its status", () => {
    expect(html()).not.toContain("<button")
    expect(html({ canCopy: true })).toContain(">Copy report</button>")
    expect(html({ canCopy: true, copied: true })).toContain(
      "<output>Copied</output>"
    )
  })

  test("the status region is there before a copy, and says when it failed", () => {
    expect(html({ canCopy: true })).toContain("<output></output>")
    expect(html({ canCopy: true, copyFailed: true })).toContain(
      "<output>Copy failed: select the report and copy it</output>"
    )
  })
})
