// DN-11 prototype: a readout for the real phone (?fps=1). Frames in the last
// second and the slowest frame of the last three seconds; then what the
// wallpaper did (painted and how long it took, painted one flat colour, or
// why it did not paint); then the number sizes the GPU gives a shader. It
// writes its text straight into the page, so reading it never re-renders
// the thing being measured.
import { useEffect, useRef } from "react"

function wallpaper(told: DOMStringMap): string {
  const size = told.size ?? ""
  if (told.painted === "yes")
    return told.drawMs
      ? `wallpaper painted ${size} in ${told.drawMs} ms`
      : `wallpaper painted ${size}, still drawing`
  if (told.painted === "flat")
    return `wallpaper FLAT ${size}: the shader ran, every point is one colour`
  if (told.painted === "no" || told.painted === "lost")
    return `wallpaper not painted: ${told.why ?? "no reason given"}`
  return "wallpaper: nothing yet"
}

export function Fps() {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const frames: { at: number; took: number }[] = []
    let frame = 0
    let last = performance.now()
    let shown = 0
    const tick = (now: number) => {
      frames.push({ at: now, took: now - last })
      last = now
      while (frames.length > 0 && now - (frames[0]?.at ?? now) > 3000)
        frames.shift()
      if (now - shown > 250 && ref.current) {
        shown = now
        const fps = frames.filter((item) => now - item.at <= 1000).length
        const worst = Math.max(...frames.map((item) => item.took))
        const wall = document.querySelector<HTMLElement>(".wall-canvas")
        ref.current.textContent = [
          `${fps} fps · worst ${worst.toFixed(0)} ms`,
          wallpaper(wall?.dataset ?? {}),
          wall?.dataset.gpu ?? "",
        ]
          .filter((line) => line !== "")
          .join("\n")
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])

  return <div ref={ref} className="fps" aria-hidden="true" />
}
