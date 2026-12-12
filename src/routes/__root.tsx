import { useEffect, type ReactNode } from "react"
import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRoute,
} from "@tanstack/react-router"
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
  component: RootComponent,
})

function RootComponent() {
  // Uncaught errors and rejections report to /api/client-errors (DN-20).
  useEffect(
    () => errorReporter.install(window, () => window.location.pathname),
    []
  )
  return (
    <RootDocument>
      <Outlet />
    </RootDocument>
  )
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
