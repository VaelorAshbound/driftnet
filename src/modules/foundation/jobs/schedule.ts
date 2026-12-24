// When a job that runs by itself is due. Cloudflare asks once an hour
// (crons/tick.ts), so an hour is the finest there is; all times are UTC.

export type Schedule =
  | { every: "hour" }
  | { every: "day"; hour: number }
  /** The 28th at most: every month has one. */
  | { every: "month"; day: number; hour: number }

const isWithin = (value: number, from: number, to: number) =>
  Number.isInteger(value) && value >= from && value <= to

/** Whether there is such a moment in every month. */
export const fits = (schedule: Schedule): boolean =>
  schedule.every === "hour" ||
  (isWithin(schedule.hour, 0, 23) &&
    (schedule.every === "day" || isWithin(schedule.day, 1, 28)))

/** The slot of the month, day or hour `now` is in; `later` counts on. */
function slotOf(schedule: Schedule, now: Date, later: number): Date {
  const [year, month] = [now.getUTCFullYear(), now.getUTCMonth()]
  if (schedule.every === "hour")
    return new Date(
      Date.UTC(year, month, now.getUTCDate(), now.getUTCHours() + later)
    )
  if (schedule.every === "day")
    return new Date(
      Date.UTC(year, month, now.getUTCDate() + later, schedule.hour)
    )
  return new Date(Date.UTC(year, month + later, schedule.day, schedule.hour))
}

/** The latest moment it was due, `now` included. */
export function lastSlot(schedule: Schedule, now: Date): Date {
  const slot = slotOf(schedule, now, 0)
  return slot <= now ? slot : slotOf(schedule, now, -1)
}

/** The next moment it is due. */
export function nextSlot(schedule: Schedule, now: Date): Date {
  const slot = slotOf(schedule, now, 0)
  return slot > now ? slot : slotOf(schedule, now, 1)
}
