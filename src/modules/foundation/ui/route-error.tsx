import { useLocation, type ErrorComponentProps } from "@tanstack/react-router"

// The error page for every route (src/router.tsx, defaultErrorComponent).
// It replaces the router's built-in one, which styles itself with style=""
// attributes that the strict CSP blocks (DN-6). Classes only, here and in
// every component: see ~/Projects/gotchas.md, "React style under a strict
// CSP". It never shows the error's text, which can hold internals; the
// report to /api/client-errors carries it (defaultOnCatch).
//
// Retry is a plain link, not a button: a full load works even when the
// crash also stopped the page from hydrating, and gets a fresh render.
export function RouteError(_props: ErrorComponentProps) {
  const href = useLocation({ select: (location) => location.href })
  return (
    <main className="route-error" role="alert">
      <h1>Something went wrong</h1>
      <p>The error was reported.</p>
      <a href={href}>Reload the page</a>
    </main>
  )
}
