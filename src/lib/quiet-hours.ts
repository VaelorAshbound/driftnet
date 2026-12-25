const MINUTE_MS = 60_000

/** Two clock times, "22:00" and "07:00". May run past midnight. */
export type Hours = { start: string; end: string }

/**
 * When it stops being quiet, if it is quiet now. It walks there by the
 * minute: a night with summer time in it is an hour shorter or longer, and
 * the clock may skip the very minute it should end at. A day of minutes takes
 * a few milliseconds.
 */
export function quietUntil(
  { start, end }: Hours,
  timeZone: string,
  now: Date
): Date | undefined {
  const clock = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  })
  const isQuiet = (time: number) => {
    const said = clock.format(time)
    return start < end
      ? said >= start && said < end
      : said >= start || said < end
  }
  let time = Math.floor(now.getTime() / MINUTE_MS) * MINUTE_MS
  if (!isQuiet(time)) return undefined
  while (isQuiet(time)) time += MINUTE_MS
  return new Date(time)
}
