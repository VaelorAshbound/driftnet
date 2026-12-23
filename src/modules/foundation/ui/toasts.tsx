import { useEffect } from "react"
import { Toaster } from "#/components/ui/toast"
import { offerUpdate, startWatching } from "./update"

/**
 * The app's toasts, for every page (src/routes/__root.tsx), and the one that
 * offers a new version. A file of its own, loaded after the page: it would
 * be a tenth of the first load, and no page needs it to draw.
 */
export default function Toasts({ entry }: { entry: string }) {
  useEffect(() => startWatching(entry, offerUpdate), [entry])
  return <Toaster />
}
