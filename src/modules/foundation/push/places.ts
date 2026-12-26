// Where a notification may lead: the app's own pages, as the route tree
// writes them (places.test.ts compares the two).
const PLACES = [
  "/",
  "/approve",
  "/deals",
  "/inbox",
  "/leads",
  "/leads/$leadId",
  "/more",
  "/more/costs",
  "/more/devices",
  "/more/jobs",
  "/more/jobs/$runId",
  "/more/notifications",
  "/more/settings",
  "/more/settings/$section",
] as const

const patterns = PLACES.map(
  (place) => new RegExp(`^${place.replace(/\$\w+/g, "[\\w-]+")}$`)
)

/** Whether there is such a page. Not whether what it shows is still there. */
export const isPlace = (path: string): path is `/${string}` =>
  patterns.some((pattern) => pattern.test(path))

export { PLACES }
