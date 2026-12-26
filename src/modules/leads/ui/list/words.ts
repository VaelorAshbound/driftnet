// What the Leads tab says (docs/design/screens.md §5).
import type {
  LeadOverview,
  LeadRow,
  LeadStatus,
  LeadView,
} from "../../contract"

export const VIEWS = [
  { view: "new", name: "New" },
  { view: "saved", name: "Saved" },
  { view: "in-contact", name: "In contact" },
  { view: "closed", name: "Closed" },
  { view: "dismissed", name: "Dismissed" },
] as const satisfies readonly { view: LeadView; name: string }[]

export const VIEW_OF: Record<LeadStatus, LeadView> = {
  new: "new",
  saved: "saved",
  contacted: "in-contact",
  talking: "in-contact",
  won: "closed",
  lost: "closed",
  dismissed: "dismissed",
}

/** What can be decided about one in the list, the first being the usual. */
export function actionsOf({
  status,
}: Pick<LeadRow, "status">): readonly LeadStatus[] {
  if (status === "new") return ["saved", "dismissed"]
  if (status === "saved") return ["dismissed"]
  if (status === "dismissed") return ["new"]
  return []
}

/** What was decided. */
export function doneWord(to: LeadStatus): string {
  if (to === "new") return "Back in New"
  return to === "dismissed" ? "Dismissed" : "Saved"
}

/** For the route: anything can stand in an address. New isn't in it. */
export const viewIn = (view: unknown): LeadView | undefined =>
  VIEWS.slice(1).find((one) => one.view === view)?.view

export const sourceIn = (source: unknown): string | undefined =>
  typeof source === "string" &&
  source.length <= 100 &&
  /^[a-z-]+\.[\w-]+$/.test(source)
    ? source
    : undefined

export const nameOf = (view: LeadView) =>
  VIEWS.find((one) => one.view === view)?.name ?? ""

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
/** The same on our server as on the device, whose zone it doesn't know. */
const date = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  timeZone: "UTC",
})

const dateAndYear = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "long",
  timeZone: "UTC",
})

/** "3 December", with its year once that could be another one. */
export const dayOf = (then: Date, now: number) =>
  (now - then.getTime() < 300 * DAY ? date : dateAndYear).format(then)

/** "40 min ago", "3 h ago", "2 days ago", then the day itself. */
export function ago(then: Date, now: number): string {
  const ms = now - then.getTime()
  if (ms < MINUTE) return "just now"
  if (ms < HOUR) return `${Math.floor(ms / MINUTE)} min ago`
  if (ms < DAY) return `${Math.floor(ms / HOUR)} h ago`
  const days = Math.floor(ms / DAY)
  if (days < 14) return days === 1 ? "1 day ago" : `${days} days ago`
  return dayOf(then, now)
}

/** "Leaves in 5 days": a new one that nobody decided about. */
export function leaves(at: Date, now: number): string {
  const days = Math.ceil((at.getTime() - now) / DAY)
  if (days <= 0) return "Leaves today"
  return days === 1 ? "Leaves in 1 day" : `Leaves in ${days} days`
}

/** A link as it is read: without https:// and a lone slash. */
export const siteOf = ({ website }: Pick<LeadRow, "website">) =>
  website?.replace(/^https?:\/\//, "").replace(/\/$/, "") ?? null

/** Only what a browser may open: it came from a stranger. */
export const linkOf = ({ website }: Pick<LeadRow, "website">) =>
  website && /^https?:\/\//.test(website) ? website : undefined

/** The text in three parts, the middle one being the words. */
export function marked(text: string, words: string): [string, string, string] {
  const low = text.toLowerCase()
  // A few letters get longer in lower case: then the place isn't the same.
  if (low.length !== text.length) return [text, "", ""]
  const at = words ? low.indexOf(words.toLowerCase()) : -1
  if (at < 0) return [text, "", ""]
  const end = at + words.length
  return [text.slice(0, at), text.slice(at, end), text.slice(end)]
}

/** What the address says: nothing about New, or about every source. */
export const addressOf = ({
  view,
  sourceId,
}: {
  view: LeadView
  sourceId: string
}) => ({ view: viewIn(view), source: sourceIn(sourceId) })

/** The name of the source that is chosen, or its id until that is here. */
export const sourceNameOf = ({
  sourceId,
  overview,
}: {
  sourceId: string
  overview: LeadOverview | null
}) =>
  overview?.sources.find((one) => one.sourceId === sourceId)?.name ?? sourceId
