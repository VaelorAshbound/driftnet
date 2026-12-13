import { createFileRoute, notFound, rootRouteId } from "@tanstack/react-router"
import { useEffect, useState } from "react"
import {
  type MetricsEnv,
  type Orientation,
  type Probe,
  type Reading,
  type Refresh,
  orientationOf,
  readMetrics,
  refreshRate,
  report,
} from "#/modules/foundation/ui/device-metrics"
import { DeviceReport } from "#/modules/foundation/ui/device-report"

// DN-7: dev only. In a production build beforeLoad answers 404 on the server
// and the root renders the 404 page (this route's own components render only
// in the browser: "data-only"), and the page's code is left out of the bundle.
// No head title: it would apply to that 404 as well.
export const Route = createFileRoute("/dev/device")({
  ssr: "data-only",
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound({ routeId: rootRouteId })
  },
  component: import.meta.env.DEV ? DevicePage : () => null,
})

// Fixed, hidden, measured, removed. Set through the CSSOM: the strict CSP
// blocks style attributes in markup, not style properties set from script.
const probe: Probe = (property, value) => {
  const el = document.createElement("div")
  el.style.position = "fixed"
  el.style.top = "0"
  el.style.left = "0"
  el.style.visibility = "hidden"
  el.style.pointerEvents = "none"
  el.style.setProperty(property, value)
  document.body.appendChild(el)
  const px = Number.parseFloat(getComputedStyle(el).getPropertyValue(property))
  el.remove()
  return Number.isFinite(px) ? px : 0
}

function windowEnv(): MetricsEnv {
  return {
    screen: window.screen,
    innerWidth: window.innerWidth,
    innerHeight: window.innerHeight,
    devicePixelRatio: window.devicePixelRatio,
    visualViewport: window.visualViewport,
    clientWidth: document.documentElement.clientWidth,
    clientHeight: document.documentElement.clientHeight,
    maxTouchPoints: navigator.maxTouchPoints,
    matches: (query) => window.matchMedia(query).matches,
    probe,
  }
}

/** This orientation's reading, keyed by the orientation it was taken in. */
function currentReading(): Partial<Record<Orientation, Reading>> {
  const reading = readMetrics(windowEnv())
  return { [orientationOf(reading)]: reading }
}

type UaData = {
  getHighEntropyValues: (hints: string[]) => Promise<Record<string, unknown>>
}

// Frames to sample: 2 s at 120 Hz, 4 s at 60 Hz.
const FRAMES = 240

function DevicePage() {
  // Client only (ssr "data-only"), so the first reading is taken here.
  const [readings, setReadings] = useState(currentReading)
  const [refresh, setRefresh] = useState<Refresh | null>(null)
  const [uaData, setUaData] = useState<Record<string, unknown> | null>(null)
  const [copyStatus, setCopyStatus] = useState<"idle" | "copied" | "failed">(
    "idle"
  )

  useEffect(() => {
    const measure = () =>
      setReadings((prev) => ({ ...prev, ...currentReading() }))
    // After a rotation the layout settles a moment after "resize".
    let settle = 0
    const later = () => {
      clearTimeout(settle)
      settle = window.setTimeout(measure, 300)
    }
    window.addEventListener("resize", later)
    screen.orientation?.addEventListener("change", later)

    const times: number[] = []
    let frame = requestAnimationFrame(function tick(t) {
      times.push(t)
      if (times.length < FRAMES) frame = requestAnimationFrame(tick)
      else setRefresh(refreshRate(times))
    })

    const ua = (navigator as Navigator & { userAgentData?: UaData })
      .userAgentData
    void ua
      ?.getHighEntropyValues(["model", "platformVersion", "fullVersionList"])
      .then(setUaData, () => setUaData({ error: "unavailable" }))

    return () => {
      clearTimeout(settle)
      cancelAnimationFrame(frame)
      window.removeEventListener("resize", later)
      screen.orientation?.removeEventListener("change", later)
    }
  }, [])

  const json = report({
    readings,
    refresh,
    userAgent: navigator.userAgent,
    uaData,
  })
  const onCopy = () => {
    void navigator.clipboard.writeText(json).then(
      () => setCopyStatus("copied"),
      () => setCopyStatus("failed")
    )
  }
  return (
    <DeviceReport
      readings={readings}
      refresh={refresh}
      json={json}
      canCopy={Boolean(navigator.clipboard)}
      copied={copyStatus === "copied"}
      copyFailed={copyStatus === "failed"}
      onCopy={onCopy}
    />
  )
}
