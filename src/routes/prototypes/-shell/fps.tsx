// DN-11 prototype: a frame-rate readout for the real phone (?fps=1). Frames
// in the last second, the slowest frame of the last three seconds, and how
// long the wallpaper took to draw. It writes its text straight into the
// page, so reading the number never re-renders the thing being measured.
import { useEffect, useRef } from "react"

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
        const paint = wall?.dataset.drawMs
        ref.current.textContent =
          `${fps} fps · worst ${worst.toFixed(0)} ms` +
          (paint ? ` · wallpaper ${paint} ms` : "")
      }
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])

  return <div ref={ref} className="fps" aria-hidden="true" />
}
