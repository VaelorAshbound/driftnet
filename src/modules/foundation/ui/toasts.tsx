import { useEffect } from "react"
import { Toaster } from "#/components/ui/toast"
import { MORE, MORE_PAGES, TABS } from "#/components/shell/places"
import { kept } from "./kept"
import { TITLES } from "./settings/section-titles"
import { offerUpdate, startWatching } from "./update"

/** What can be opened without a connection (DN-26), once you have been in the
 *  app; a page of its own, like a run, once you have been there. */
const PAGES = [
  ...[...TABS, MORE, ...MORE_PAGES].map(({ to }) => to),
  ...Object.keys(TITLES).map((id) => `/more/settings/${id}`),
]

/**
 * The app's toasts, for every page (src/routes/__root.tsx), and the one that
 * offers a new version; and what it keeps to read offline. A file of its own,
 * loaded after the page: it would be a tenth of the first load, and no page
 * needs it to draw.
 */
export default function Toasts({ entry }: { entry: string }) {
  useEffect(() => startWatching(entry, offerUpdate), [entry])
  useEffect(() => kept.start(entry, PAGES), [entry])
  return <Toaster />
}
