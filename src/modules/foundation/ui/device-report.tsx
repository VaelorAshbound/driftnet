import { Card, CardContent } from "#/components/ui/card"
import type { Orientation, Reading, Refresh } from "./device-metrics.ts"

// DN-7: the view of the /dev/device page (src/routes/dev/device.tsx
// does the measuring). Unstyled on purpose: the design starts in DN-11, and
// these numbers are what it starts from.

type Props = {
  readings: Partial<Record<Orientation, Reading>>
  refresh: Refresh | null
  json: string
  /** navigator.clipboard exists only in a secure context. */
  canCopy: boolean
  copied: boolean
  copyFailed: boolean
  onCopy: () => void
}

const ORIENTATIONS: [Orientation, string][] = [
  ["portrait", "Portrait"],
  ["landscape", "Landscape"],
]

function rows(r: Reading): [string, string][] {
  const { screen: s, viewport: v, safeArea: a, units: u, media: m } = r
  return [
    [
      "Screen",
      `${s.width} × ${s.height} (available ${s.availWidth} × ${s.availHeight})`,
    ],
    ["Window", `${v.innerWidth} × ${v.innerHeight}`],
    ["Layout viewport", `${v.clientWidth} × ${v.clientHeight}`],
    [
      "Visual viewport",
      v.visualWidth === null
        ? "not available"
        : `${v.visualWidth} × ${v.visualHeight} at scale ${v.scale}`,
    ],
    ["Device pixel ratio", String(r.dpr)],
    [
      "Safe area (top / right / bottom / left)",
      `${a.top} / ${a.right} / ${a.bottom} / ${a.left}`,
    ],
    ["100svh / 100lvh / 100dvh", `${u.svh} / ${u.lvh} / ${u.dvh}`],
    [
      "Orientation",
      `${r.orientation.type}${r.orientation.angle === null ? "" : `, ${r.orientation.angle}°`}`,
    ],
    ["Display mode", r.displayMode],
    ["Touch points", String(r.maxTouchPoints)],
    ["Pointer / hover", `${m.pointer} / ${m.hover ? "hover" : "no hover"}`],
    [
      "Color scheme / reduced motion",
      `${m.colorScheme} / ${m.reducedMotion ? "reduce" : "no preference"}`,
    ],
    ["Color gamut / dynamic range", `${m.colorGamut} / ${m.dynamicRange}`],
  ]
}

function copyMessage(props: Props): string {
  if (props.copied) return "Copied"
  if (props.copyFailed) return "Copy failed: select the report and copy it"
  return ""
}

export function DeviceReport(props: Props) {
  const { refresh } = props
  return (
    // On a glass card: text never sits straight on the wallpaper (tokens.md
    // rule 4; it measured 4.7:1 at night there). The main column is 600px;
    // the body's safe-area margins are the gutter.
    <main>
      <Card className="mx-auto max-w-[600px]">
        <CardContent>
          <h1>Device diagnostics</h1>
          <p>
            These readings stay on this phone until you copy them. Measure in
            portrait, rotate the phone once for landscape, then send the report
            below.
          </p>
          {ORIENTATIONS.map(([key, label]) => {
            const reading = props.readings[key]
            return (
              <section key={key} aria-labelledby={`device-${key}`}>
                <h2 id={`device-${key}`}>{label}</h2>
                {reading ? (
                  <dl>
                    {rows(reading).map(([name, value]) => (
                      <div key={name}>
                        <dt>{name}</dt>
                        <dd>{value}</dd>
                      </div>
                    ))}
                  </dl>
                ) : (
                  <p>{`Rotate the phone to measure ${key}.`}</p>
                )}
              </section>
            )
          })}
          <section aria-labelledby="device-refresh">
            <h2 id="device-refresh">Refresh rate</h2>
            <p>
              {refresh
                ? `${refresh.medianHz} Hz median, ${refresh.peakHz} Hz peak (${refresh.frames} frames)`
                : "Measuring…"}
            </p>
          </section>
          <section aria-labelledby="device-report-heading">
            <h2 id="device-report-heading">Report</h2>
            <label htmlFor="device-report">Report (JSON)</label>
            <textarea
              id="device-report"
              readOnly
              rows={12}
              value={props.json}
            />
            {/* The <output> (a status live region) is there before the click, so
            screen readers announce the text that appears in it. */}
            {props.canCopy && (
              <p>
                <button type="button" onClick={props.onCopy}>
                  Copy report
                </button>{" "}
                <output>{copyMessage(props)}</output>
              </p>
            )}
          </section>
        </CardContent>
      </Card>
    </main>
  )
}
