import { useSyncExternalStore } from "react"
import { link } from "./link-flows"

/** Unknown (null) until the browser has the page. */
export const useLinkToken = () =>
  useSyncExternalStore(link.onChange, link.token, () => null)
