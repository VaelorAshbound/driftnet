// How old something on the screen is, in words (DN-26).
const time = new Intl.DateTimeFormat("en-GB", {
  hour: "2-digit",
  minute: "2-digit",
})
const day = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long" })

/** "14:05", or "24 December at 14:05" when that wasn't today. */
export function timeOf(at: number, now = Date.now()): string {
  const on = day.format(at) === day.format(now) ? "" : `${day.format(at)} at `
  return `${on}${time.format(at)}`
}

/** "at 14:05", or "on 24 December at 14:05". */
export function whenLoaded(at: number, now = Date.now()): string {
  const words = timeOf(at, now)
  return `${words.includes(" at ") ? "on" : "at"} ${words}`
}
