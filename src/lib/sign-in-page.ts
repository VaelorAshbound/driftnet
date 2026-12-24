// The sign-in page's address (DN-17, ADR 0008): the one page for someone who
// isn't signed in, and where they go from there.

export const SIGN_IN = "/sign-in"

/** For someone who wanted `page` (its path and query), if it was one, and
 *  what the sign-in page should tell them. */
export function signInFor(page?: string, why?: "signed-out") {
  if (!page) return SIGN_IN
  const query = new URLSearchParams({ next: page, ...(why && { why }) })
  return `${SIGN_IN}?${query.toString()}`
}

/**
 * The full address to go to once signed in, from the sign-in page's query.
 * Anyone can write that: another site, or anything that isn't a page of
 * ours, is Today instead.
 */
export function pageAfter(search: string, origin: string): string {
  const today = `${origin}/`
  const next = new URLSearchParams(search).get("next") ?? "/"
  if (!URL.canParse(next, today)) return today
  const { href, origin: site, pathname } = new URL(next, today)
  // Whole, never its path alone: "/.//evil.example" has the path
  // "//evil.example", which is another site by itself.
  return site === origin && !pathname.startsWith(SIGN_IN) ? href : today
}
