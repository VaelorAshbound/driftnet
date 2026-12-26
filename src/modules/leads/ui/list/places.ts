// Where things are in the Leads list: the ids the focus goes to, and which
// lead stands over which.
import type { LeadRow } from "../../contract"

export const LIST = "leads-list"
export const SEARCH = "leads-search"
/** What can be looked for: so many letters. */
export const MOST_WORDS = 100
/** "Add a lead", in the top row or, while there are none, in its place. */
export const ADD = "leads-add"
export const TRY_AGAIN = "leads-again"
/** Where the next ones come, and its button when they didn't. */
export const END = "leads-end"
export const MORE = "leads-more"
const ROW = "lead-"
export const rowOf = (leadId: string) => `${ROW}${leadId}`
/** The lead whose row this is, or is in. */
export const leadAt = (place: Pick<Element, "closest"> | null) =>
  place?.closest(`li[id^="${ROW}"]`)?.id.slice(ROW.length)
/** The name in it: what a screen reader says for the row. */
export const titleOf = (leadId: string) => `${rowOf(leadId)}-name`
/** The link in it to the lead's own page. */
export const openOf = (leadId: string) => `${rowOf(leadId)}-open`
/** Pointing at a row is for nothing while another one has the ring of the
 *  keyboard: the list also moves under a mouse that stands still. */
export const pointed =
  (tell: (leadId: string) => void) => (event: { target: object }) => {
    const target = event.target as Element
    const list = target.closest("ul")
    if (!list?.querySelector("li:focus-visible, li :focus-visible"))
      ofLead(tell)({ target })
  }
/** For an event of the list: tells the lead it happened in, if any. */
export const ofLead =
  (tell: (leadId: string) => void) =>
  ({ target }: { target: Pick<Element, "closest"> }) => {
    const leadId = leadAt(target)
    if (leadId) tell(leadId)
  }

type Place = Pick<LeadRow, "createdAt" | "leadId">
/** Newest first, as our server sorts them. */
export const byAge = (a: Place, b: Place) =>
  b.createdAt.getTime() - a.createdAt.getTime() ||
  (a.leadId < b.leadId ? 1 : -1)
export const isOlder = (row: Place, than: Place) =>
  row.leadId !== than.leadId && byAge(row, than) > 0
