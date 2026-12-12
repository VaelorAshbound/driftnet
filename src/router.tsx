import { createRouter } from "@tanstack/react-router"
import {
  errorReporter,
  toReport,
} from "#/modules/foundation/ui/error-reporting"
import { routeTree } from "./routeTree.gen"

export function getRouter() {
  return createRouter({
    routeTree,
    defaultPreload: "intent",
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
