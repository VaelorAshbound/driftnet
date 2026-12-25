import { useSyncExternalStore } from "react"
import { loadingSays } from "#/lib/loading-says"

/** Empty until a screen has been loading for a moment. Here from the first
 *  paint, whatever screen comes: that is what makes it heard. */
export function LoadingSays() {
  const { subscribe, words } = loadingSays
  const said = useSyncExternalStore(subscribe, words, () => "")
  return (
    <span data-slot="loading-says" aria-live="polite" className="sr-only">
      {said}
    </span>
  )
}
