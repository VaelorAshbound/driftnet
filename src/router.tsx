import { createRouter } from "@tanstack/react-router"
import { createIsomorphicFn } from "@tanstack/react-start"
import { newNonce } from "#/lib/csp"
import {
  errorReporter,
  toReport,
} from "#/modules/foundation/ui/error-reporting"
import { NotFound } from "#/modules/foundation/ui/not-found"
import { RouteError } from "#/modules/foundation/ui/route-error"
import { routeTree } from "./routeTree.gen"

// A fresh CSP nonce for each server render (DN-6). Start puts it on every
// script and style tag it writes; the root route sends the matching
// Content-Security-Policy. In the browser there is none to make.
const ssrOptions = createIsomorphicFn()
  .server(() => ({ nonce: newNonce() }))
  .client(() => undefined)

export function getRouter() {
  return createRouter({
    routeTree,
    defaultPreload: "intent",
    // A new screen opens at its top; going back returns to where you were.
    scrollRestoration: true,
    ssr: ssrOptions(),
    // The built-in error page breaks the strict CSP (route-error.tsx).
    defaultErrorComponent: RouteError,
    // Every route, nested ones included (not-found.tsx).
    defaultNotFoundComponent: NotFound,
    // Route error boundaries report to /api/client-errors (DN-20).
    defaultOnCatch: (error) => {
      void errorReporter.report(
        toReport("boundary", error, globalThis.location?.pathname ?? "")
      )
    },
  })
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>
  }
}
