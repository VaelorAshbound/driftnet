import { useEffect, type ReactNode } from "react"
import {
  HeadContent,
  Outlet,
  Scripts,
  createRootRoute,
} from "@tanstack/react-router"
import { THEME_COLOR } from "#/lib/brand"
import appCss from "#/styles/app.css?url"
// The Latin file of the font is on every page: fetch it with the CSS, not
// after (tokens.md, Type; audit A5). Same file the stylesheet points at.
import fontLatin from "@fontsource-variable/hanken-grotesk/files/hanken-grotesk-latin-wght-normal.woff2?url"
import { pageCsp } from "#/lib/csp"
import { errorReporter } from "#/modules/foundation/ui/error-reporting"
import { pageTitle } from "#/modules/foundation/ui/not-found"
import { registerServiceWorker } from "#/modules/foundation/ui/service-worker"

export const Route = createRootRoute({
  // A 404, at any depth, gets its own title (not-found.tsx).
  head: ({ matches }) => ({
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1, viewport-fit=cover",
      },
      // Dark mode gets the browser's dark page, not a white one under the
      // navy status bar, until the design (DN-11) styles it (DN-10).
      { name: "color-scheme", content: "light dark" },
      // The owner's private app: never indexed (SPEC-foundation.md §8).
      { name: "robots", content: "noindex, nofollow" },
      { title: pageTitle(matches) },
    ],
    // Without a linked icon the browser asks for /favicon.ico, gets a 404 and
    // logs it (Lighthouse Best Practices). The manifest makes it installable
    // (DN-10, test/manifest.test.ts).
    links: [
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "manifest", href: "/manifest.webmanifest" },
      { rel: "stylesheet", href: appCss },
      {
        rel: "preload",
        href: fontLatin,
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
      },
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
  // The service worker exists only in a build (DN-10). A failed register
  // or install is reported (foundation/ui/service-worker.ts).
  useEffect(() => {
    if (import.meta.env.PROD && "serviceWorker" in navigator)
      void registerServiceWorker(
        navigator.serviceWorker,
        errorReporter.report,
        () => window.location.pathname
      )
  }, [])
  return <Outlet />
}

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
        {/* Status bar and task switcher color, per scheme (DN-10). Here,
            not in head(): the router keeps one meta per name. */}
        <meta
          name="theme-color"
          content={THEME_COLOR.light}
          media="(prefers-color-scheme: light)"
        />
        <meta
          name="theme-color"
          content={THEME_COLOR.dark}
          media="(prefers-color-scheme: dark)"
        />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}
