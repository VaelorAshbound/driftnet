// What the Costs screen says in numbers and dates (docs/design/screens.md §4).
// Months are UTC's, as the ledger counts them.
import type { SpendSummary } from "../../contract"

/** 2340: "$23.40". What was spent, to the cent. */
export const money = (cents: number) =>
  (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" })

/** 6000: "$60". A cap. Cents only where there are some. */
export const cap = (cents: number) =>
  cents % 100 === 0 ? money(cents).slice(0, -3) : money(cents)

const monthOf = (id: string) => new Date(`${id}-01T00:00:00Z`)

function after(month: Date) {
  return new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + 1, 1))
}

const inWords = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat("en-GB", {
    ...options,
    timeZone: "UTC",
  })
  return (date: Date) => format.format(date)
}
const dayAndMonth = inWords({ day: "numeric", month: "long" })
const monthAndYear = inWords({ month: "long", year: "numeric" })

/** "2026-12": "December 2026". */
export const monthName = (id: string) => monthAndYear(monthOf(id))

/** "outreach.draft-first-email": "Outreach: draft first email". */
export function taskName(id: string): string {
  const [module = "", ...rest] = id.split(".")
  const name = rest.join(" ").replaceAll("-", " ")
  return `${module.charAt(0).toUpperCase()}${module.slice(1)}: ${name}`
}

/** What one call cost. Most cost less than a cent, and that isn't one. */
export function each(cents: number, calls: number): string {
  if (calls === 0) return "–"
  return cents < calls ? "<$0.01" : money(Math.round(cents / calls))
}

export const SERVICES = {
  openrouter: "AI (OpenRouter)",
  "browser-run": "Browser runs",
  email: "Email",
  neon: "Database",
  other: "Other",
} as const

const DAY = 24 * 60 * 60 * 1000
/** Before that, one busy day would say too much. */
const ENOUGH_DAYS = 3

/** Where the month ends at this pace. Null: too early to say, or nothing to
 *  say it of. */
export function forecast({
  month,
  asOf,
  spentCents,
  capCents,
}: Pick<SpendSummary, "month" | "asOf" | "spentCents" | "capCents">):
  | string
  | null {
  const start = monthOf(month)
  const end = after(start)
  const days = (asOf.getTime() - start.getTime()) / DAY
  if (days < ENOUGH_DAYS || spentCents === 0 || spentCents >= capCents)
    return null
  const perDay = spentCents / days
  const length = (end.getTime() - start.getTime()) / DAY
  const total = Math.floor((perDay * length) / 100) * 100
  if (perDay * length <= capCents) {
    const last = dayAndMonth(new Date(end.getTime() - DAY))
    const about = total === 0 ? "less than $1" : `about ${cap(total)}`
    return `At this pace: ${about} by ${last}, under the ${cap(capCents)} cap.`
  }
  const day = new Date(start.getTime() + (capCents / perDay) * DAY)
  return `At this pace the cap is reached around ${dayAndMonth(day)}. AI would pause then.`
}
