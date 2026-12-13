import { useEffect, type ReactNode } from "react"
import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRoute,
} from "@tanstack/react-router"
import { pageCsp } from "#/lib/csp"
import { errorReporter } from "#/modules/foundation/ui/error-reporting"

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1, viewport-fit=cover",
      },
      // The owner's private app: never indexed (SPEC-foundation.md §8).
      { name: "robots", content: "noindex, nofollow" },
      { title: "Driftnet" },
    ],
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
})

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
