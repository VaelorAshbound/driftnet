// The Leads tab and its address (DN-69): the address has the view and the
// source, its history entry the words, which can be a person's name.
import type { AnyRouter, RouterHistory } from "@tanstack/react-router"
import type { Asked, LeadsPage } from "./leads-page"
import { addressOf } from "./words"

declare module "@tanstack/react-router" {
  interface HistoryState {
    /** The words of a search in the leads: in the browser only. */
    words?: string
  }
}

type Router = Pick<AnyRouter, "latestLocation" | "navigate" | "state"> & {
  history: RouterHistory
}

/** The tab beside this one, while a finger swipes to it: it opens on New. */
export const openBeside = (page: LeadsPage) =>
  void page.open({ view: "new", sourceId: "", words: "" })

/** From this address on, until another one: asks the page for what it says,
 *  and writes down what is typed. */
export function followAddress(
  page: LeadsPage,
  router: Router,
  at: Pick<Asked, "view" | "sourceId">
): () => void {
  let { words = "" } = router.state.location.state
  const { pathname, searchStr } = router.state.location
  void page.open({ ...at, words })

  const stopWriting = page.subscribe(() => {
    const { words: now, sourceId } = page.state()
    if (now === words && sourceId === at.sourceId) return
    // On the way to another page: that entry is not ours.
    if (router.latestLocation.pathname !== pathname) return
    words = now
    void router.navigate({
      to: ".",
      search: addressOf({ view: at.view, sourceId }),
      state: (entry) => ({ ...entry, words }),
      replace: true,
      resetScroll: false,
    })
  })
  // Back to an entry of the same address: nothing else would notice.
  const stopReading = router.history.subscribe(({ location, action }) => {
    if (action.type === "PUSH" || action.type === "REPLACE") return
    if (location.pathname !== pathname || location.search !== searchStr) return
    words = location.state.words ?? ""
    void page.open({ ...at, words })
  })
  return () => {
    stopWriting()
    stopReading()
  }
}

/** Opens a lead's page, for what isn't a link: the message after adding. */
export const toLead =
  (router: Pick<AnyRouter, "navigate">) => (leadId: string, leadName: string) =>
    void router.navigate({
      to: "/leads/$leadId",
      params: { leadId },
      state: { leadName },
    })
