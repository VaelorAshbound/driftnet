// Taps before the page's code (DN-98). The server's drawing is there to read
// first, and on a slow connection its buttons do nothing for a second or two.
// What is tapped meanwhile is kept, and tapped again once they work.

type Button = Pick<HTMLElement, "click" | "isConnected">
export type TapHost = Pick<
  Window,
  "document" | "setTimeout" | "clearTimeout"
> & {
  /** Undefined, but there: over, and a script that comes late keeps none. */
  driftnetTaps?: { tapped: Set<Button>; stop: () => void } | undefined
}

/**
 * Runs as an inline script inside the screen it is for, so it must stand
 * alone: no imports, nothing from this module.
 */
export function keepTaps(host: TapHost): void {
  if ("driftnetTaps" in host) return
  const tapped = new Set<Button>()
  let isKeeping = true
  const keep = ({ target }: Event) => {
    const button = (target as Element).closest<HTMLElement>("main button")
    // Not one that makes React start this screen at once: that one it
    // answers itself, before this timer.
    host.setTimeout(() => {
      if (button && isKeeping) tapped.add(button)
    })
  }
  host.document.addEventListener("click", keep, true)
  const stop = () => {
    isKeeping = false
    host.document.removeEventListener("click", keep, true)
  }
  host.driftnetTaps = { tapped, stop }
}

/** keepTaps as the source of an inline script, for <ScriptOnce>. */
export const earlyTapsScript = `(${keepTaps.toString()})(window)`

/** In a layout effect: the buttons work from here on. */
export function stopKeepingTaps(host: TapHost): void {
  host.driftnetTaps?.stop()
}

/** The screen is gone, or never came: nothing is tapped any more. */
export function dropTaps(host: TapHost): void {
  stopKeepingTaps(host)
  host.driftnetTaps = undefined
}

/** Once the screen is ready to answer them. One after the other, as a thumb
 *  does: `pauseMs` is what the screen needs in between. Returns how to stop. */
export function tapAgain(host: TapHost, pauseMs: number): () => void {
  const waiting = [...(host.driftnetTaps?.tapped ?? [])]
  dropTaps(host)
  let timer: number | undefined
  const next = () => {
    const button = waiting.shift()
    if (!button) return
    if (button.isConnected) button.click()
    timer = host.setTimeout(next, pauseMs)
  }
  next()
  return () => host.clearTimeout(timer)
}
