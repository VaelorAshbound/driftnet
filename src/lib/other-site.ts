/**
 * Whether a page of another site sent a request, `runtimedrift.dev` included.
 * Browsers say so in Sec-Fetch-Site, which no page can change; one too old
 * for that (Safari before 16.4) still sends the page's Origin with a POST.
 * Neither header: not a browser, so no session that a page could misuse.
 */
export function fromOtherSite(
  url: string | URL,
  headers: Readonly<Record<string, unknown>>
): boolean {
  const { "sec-fetch-site": site, origin } = headers
  if (site !== undefined) return site !== "same-origin"
  return origin !== undefined && origin !== new URL(url).origin
}
