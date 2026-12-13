import { Link } from "@tanstack/react-router"

// The 404 page for every route (src/router.tsx, defaultNotFoundComponent):
// the router gives a 404 to the deepest matched route, not the root (fuzzy
// mode), so a root-only notFoundComponent misses /settings/xyz. The router's
// own is a bare <p>, which fails axe (no main landmark, no h1). Placeholder
// until the shell (DN-14) designs it.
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
// marks a root 404 with _notFound and a nested one with status "notFound".
export function pageTitle(matches: readonly MatchState[]): string {
  const notFound = matches.some((m) => m._notFound || m.status === "notFound")
  return notFound ? "Page not found · Driftnet" : "Driftnet"
}
