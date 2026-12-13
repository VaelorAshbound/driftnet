import { Link } from "@tanstack/react-router"

// The 404 page for every route (src/router.tsx, defaultNotFoundComponent):
// an unknown path renders it inside the deepest layout that matched (fuzzy
// mode), so a section's 404 keeps that section's frame. The router's own is
// a bare <p>, which fails axe (no main landmark, no h1). Placeholder until
// the shell (DN-14) designs it.
export function NotFound() {
  return (
    <main>
      <h1>Page not found</h1>
      <p>
        <Link to="/">Back to Driftnet</Link>
      </p>
    </main>
  )
}

type MatchState = { status: string; _notFound?: boolean }

// The page title, for the root route's head(): a 404 gets its own, so a
// screen reader announces which page it is (WCAG 2.4.2). TanStack Router
// marks the match that shows the 404, which isn't always the root: an
// unknown path sets _notFound (on the root, or on the layout it fell
// inside); a loader that throws notFound() sets status "notFound".
export function pageTitle(matches: readonly MatchState[]): string {
  const notFound = matches.some((m) => m._notFound || m.status === "notFound")
  return notFound ? "Page not found · Driftnet" : "Driftnet"
}
