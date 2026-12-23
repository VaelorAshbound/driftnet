/**
 * Whether a page of another site sent a request, `runtimedrift.dev` included:
 * every browser says so in Sec-Fetch-Site, which no page can change. Without
 * the header it isn't a browser of today, so it carries no session.
 */
export const fromOtherSite = (secFetchSite: unknown): boolean =>
  secFetchSite !== undefined && secFetchSite !== "same-origin"
