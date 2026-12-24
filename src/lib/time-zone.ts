/** Whether this is the name of a time zone, as "Europe/Berlin" is. */
export function isTimeZone(name: string): boolean {
  // Chrome also takes offsets, like "+01:00", which know no summer time.
  if (!/^[A-Z]/.test(name)) return false
  try {
    new Intl.DateTimeFormat("en", { timeZone: name })
    return true
  } catch {
    return false
  }
}
