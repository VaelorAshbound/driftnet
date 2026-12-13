import { useEffect, type ReactNode } from "react"
import {
  HeadContent,
  Link,
  Outlet,
  Scripts,
  createRootRoute,
} from "@tanstack/react-router"
import { pageCsp } from "#/lib/csp"
import { errorReporter } from "#/modules/foundation/ui/error-reporting"

export const Route = createRootRoute({
  // A 404 marks the root match _notFound (TanStack Router): it gets its own
  // title, so a screen reader announces which page it is (WCAG 2.4.2).
  head: ({ match }) => ({
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1, viewport-fit=cover",
      },
      // The owner's private app: never indexed (SPEC-foundation.md §8).
      { name: "robots", content: "noindex, nofollow" },
      { title: match._notFound ? "Page not found · Driftnet" : "Driftnet" },
    ],
    // Without a linked icon the browser asks for /favicon.ico, gets a 404 and
    // logs it (Lighthouse Best Practices). Placeholder until the PWA icons.
    links: [{ rel: "icon", href: "/favicon.svg", type: "image/svg+xml" }],
  }),
  // Strict CSP for every page, with this render's nonce (src/router.tsx,
  // src/lib/csp.ts). Without one (never on the server) the Worker entry
  // sends the allow-nothing policy, so a page fails closed. No cache may
  // store a page: a stored copy would reuse its nonce.
  headers: ({ ssr }) => ({
    "Cache-Control": "private, no-store",
    ...(ssr?.nonce
      ? { "Content-Security-Policy": pageCsp(ssr.nonce) }
      : undefined),
  }),
  // The document shell wraps the page, the error page and the 404 alike,
  // so a crash still gets the nonced scripts and the head.
  shellComponent: RootDocument,
  component: RootComponent,
  notFoundComponent: NotFound,
})

// Placeholder until the shell (DN-14) designs it. The router's default is a
// bare <p>, which fails axe (no main landmark, no h1).
function NotFound() {
  return (
    <main>
      <h1>Page not found</h1>
      <p>
        <Link to="/">Back to Driftnet</Link>
      </p>
    </main>
  )
}

function RootComponent() {
  // Uncaught errors and rejections report to /api/client-errors (DN-20).
  useEffect(
    () => errorReporter.install(window, () => window.location.pathname),
    []
  )
  return <Outlet />
}

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}
