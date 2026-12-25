// What the server and the Costs screen both know about the monthly cap.

/** $1,000: more is a slip of the finger. */
export const MAX_CAP_CENTS = 100_000

/** From here on the owner is told. */
const NEAR = 0.8

const dayAndMonth = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  timeZone: "UTC",
})

/** "2026-12": "1 January", when AI may spend again. Months are UTC's. */
export function nextStart(month: string): string {
  const start = new Date(`${month}-01T00:00:00Z`)
  start.setUTCMonth(start.getUTCMonth() + 1)
  return dayAndMonth.format(start)
}

export type CapLevel = "off" | "calm" | "near" | "reached"

export function capLevel(spentCents: number, capCents: number): CapLevel {
  if (capCents === 0) return "off"
  if (spentCents >= capCents) return "reached"
  return spentCents >= capCents * NEAR ? "near" : "calm"
}
