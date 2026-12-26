import { useSyncExternalStore } from "react"

/** From here on there is a column beside the page (app.css, --side-width). */
const media = () => window.matchMedia("(width >= 64rem)")

export const width = {
  isWide: () => media().matches,
  subscribe: (listener: () => void) => {
    const wide = media()
    wide.addEventListener("change", listener)
    return () => wide.removeEventListener("change", listener)
  },
}

/** Our server can't know: there it is a phone. */
export const useWide = () =>
  useSyncExternalStore(width.subscribe, width.isWide, () => false)
