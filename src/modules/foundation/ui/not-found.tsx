import { CompassIcon } from "@phosphor-icons/react"
import { Link } from "@tanstack/react-router"
import { EmptyScreen, TabScreen } from "#/components/shell/screen"
import { buttonVariants } from "#/components/ui/button"

// The 404 screen (docs/design/screens.md §1): it says so, with one way on.
// It sits in the app's frame: an unknown path, at any depth, gets one from
// the root route (src/routes/__root.tsx), and a loader's notFound() under
// _app is inside it already (src/router.tsx, the default).
export function NotFound() {
  return (
    <TabScreen name="Page not found">
      <EmptyScreen
        icon={<CompassIcon />}
        title="This page doesn't exist"
        action={
          <Link to="/" className={buttonVariants()}>
            Go to Today
          </Link>
        }
      >
        The link may be old or mistyped. Nothing else is affected.
      </EmptyScreen>
    </TabScreen>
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
  if (notFound) return "Page not found · Driftnet"
  // A loader that failed (route-error.tsx), unless the screen has a title.
  const failed = matches.some((m) => m.status === "error")
  return failed ? "Something went wrong · Driftnet" : "Driftnet"
}
