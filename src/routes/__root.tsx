import {
  lazy,
  Suspense,
  useEffect,
  type ComponentType,
  type ReactNode,
} from "react"
import {
  HeadContent,
  Outlet,
  ScriptOnce,
  Scripts,
  createRootRoute,
  useHydrated,
  useRouter,
} from "@tanstack/react-router"
import { focusOnNavigation } from "#/components/shell/focus"
import { THEME_COLOR } from "#/lib/brand"
import { themeScript, watchTheme } from "#/lib/theme"
import appCss from "#/styles/app.css?url"
// The Latin file of the font is on every page: fetch it with the CSS, not
// after (tokens.md, Type; audit A5). Same file the stylesheet points at.
import fontLatin from "@fontsource-variable/hanken-grotesk/files/hanken-grotesk-latin-wght-normal.woff2?url"
import { pageCsp } from "#/lib/csp"
import { errorReporter } from "#/modules/foundation/ui/error-reporting"
import { NotFound, pageTitle } from "#/modules/foundation/ui/not-found"
import { registerServiceWorker } from "#/modules/foundation/ui/service-worker"

// After the page, by itself (foundation/ui/toasts.tsx). Without it, offline
// or after a deploy, the page stands: a toast is never the only way to do
// something.
const Toasts = lazy<ComponentType<{ entry: string }>>(() =>
  import("#/modules/foundation/ui/toasts").catch(() => ({
    default: () => null,
  }))
)

// Without its file, offline or after a deploy, the page itself still says so.
const NotFoundPage = lazy(() =>
  import("#/modules/foundation/ui/not-found-page").catch(() => ({
    default: NotFound,
  }))
)

export const Route = createRootRoute({
  // A 404, at any depth, gets its own title (not-found.tsx).
  head: ({ matches }) => ({
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        content: "width=device-width, initial-scale=1, viewport-fit=cover",
      },
      // Both schemes are supported; the theme (src/lib/theme.ts) picks one.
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
  // sends the allow-nothing policy, so a page fails closed. No shared or
  // HTTP cache may store a page: a stored copy would reuse its nonce. The
  // service worker keeps one on purpose, for when there is no network, and
  // byte for byte (docs/adr/0013).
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
  // An unknown path, at any depth, comes here (the router looks for the
  // deepest route that names its own), so the frame is drawn once.
  notFoundComponent: () => (
    <Suspense fallback={null}>
      <NotFoundPage />
    </Suspense>
  ),
})

function RootComponent() {
  const router = useRouter()
  const hydrated = useHydrated()
  useEffect(() => focusOnNavigation(router, document), [router])
  // Uncaught errors and rejections report to /api/client-errors (DN-20).
  useEffect(
    () => errorReporter.install(window, () => window.location.pathname),
    []
  )
  // The theme follows the system (in system mode) and other tabs (DN-13).
  useEffect(() => watchTheme(window, THEME_COLOR), [])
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
  return (
    <>
      <Outlet />
      {hydrated ? (
        <Suspense fallback={null}>
          {/* This file is built into the app's entry: its name says which
              version the page runs. */}
          <Toasts entry={new URL(import.meta.url).pathname} />
        </Suspense>
      ) : null}
    </>
  )
}

function RootDocument({ children }: { children: ReactNode }) {
  return (
    // The theme script sets <html>'s class before React hydrates, so the
    // class differs from the server's on purpose (one level deep only).
    <html lang="en" suppressHydrationWarning>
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
        {/* After the theme-color tags, which it sets: the stored theme on
            <html> before the first paint (DN-13). Nonced, and removed once
            it has run. */}
        <ScriptOnce>{themeScript(THEME_COLOR)}</ScriptOnce>
      </head>
      <body>
        {children}
        {/* What a page is put in front of, also one drawn later: else it
            lands after the toasts, which add themselves to the end. */}
        <div hidden />
        <Scripts />
      </body>
    </html>
  )
}
