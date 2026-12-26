// Taps before the page's code (DN-98). The server's drawing is there to read
// first, and on a slow connection its buttons do nothing for a second or two.
// What is tapped meanwhile is kept, and tapped again once they work.

type Button = Pick<HTMLElement, "click" | "isConnected">
export type TapHost = Pick<Window, "document" | "setTimeout"> & {
  driftnetTaps?: { tapped: Set<Button>; stop: () => void } | undefined
}

/**
 * Runs as an inline script inside the screen it is for, so it must stand
 * alone: no imports, nothing from this module.
 */
function keepTaps(host: TapHost): void {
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

/** Once the screen is ready to answer them. */
export function tapAgain(host: TapHost): void {
  const tapped = host.driftnetTaps?.tapped ?? []
  host.driftnetTaps = undefined
  for (const button of tapped) if (button.isConnected) button.click()
}
