// The sign-in page's address (DN-17, ADR 0008): the one page for someone who
// isn't signed in, and where they go from there.

export const SIGN_IN = "/sign-in"

/** The pages that links in our mails lead to: open to anyone, like the
 *  sign-in page. What such a link may do hangs on its token. */
const FROM_A_MAIL = ["/reset-password", "/confirm-email"]
export const isOpenToAll = (pathname: string) =>
  pathname === SIGN_IN || FROM_A_MAIL.includes(pathname)

/** What can have brought someone to the sign-in page. */
export const WHYS = ["signed-out", "password-saved"] as const

/** For someone who wanted `page` (its path and query), if it was one, and
 *  what the sign-in page should tell them. */
export function signInFor(page?: string, why?: (typeof WHYS)[number]) {
  if (!page && !why) return SIGN_IN
  const query = new URLSearchParams({
    ...(page && { next: page }),
    ...(why && { why }),
  })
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
  const { href, pathname } = new URL(next, today)
  // Whole, never its path alone: "/.//evil.example" has the path
  // "//evil.example", which is another site by itself.
  return href.startsWith(today) && !pathname.startsWith(SIGN_IN) ? href : today
}
