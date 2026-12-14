// DN-11: the design prototype for the app shell (the /prototype skill).
// Dev only: in a production build beforeLoad answers 404 and the component
// and its styles are dropped (e2e/prototype.spec.ts checks). The variants
// live in ./-shell (the "-" keeps them out of the route tree).
//   ?v=1..3                   which variant
//   ?state=live|empty|loading the Today screen's content
//   ?theme=system|light|dark  the color scheme
import {
  createFileRoute,
  notFound,
  rootRouteId,
  useNavigate,
} from "@tanstack/react-router"
import { ShellPrototype } from "./-shell/harness"
import chromeCss from "./-shell/chrome.css?url"
import lanternCss from "./-shell/lantern.css?url"
import mosaicCss from "./-shell/mosaic.css?url"
import pickerCss from "./-shell/picker.css?url"
import reefCss from "./-shell/reef.css?url"

// The type files are linked by path, not imported: an imported stylesheet's
// fonts are copied into the build even though the stylesheet is dropped, and
// the service worker would precache them. The dev server serves this file
// from the source tree.
const fontsCss = "/src/routes/prototypes/-shell/fonts.css"

// Plain parsing, not Zod: this file's route options load on every page, and
// Zod's one-time eval test is a CSP violation there (gotchas, "Zod's eval
// test under a strict CSP").
const STATES = ["live", "empty", "loading"] as const
const THEMES = ["system", "light", "dark"] as const
function oneOf<T extends string>(
  allowed: readonly T[],
  value: unknown,
  fallback: T
): T {
  return allowed.find((item) => item === value) ?? fallback
}
function search(raw: Record<string, unknown>) {
  return {
    v: raw.v === 2 || raw.v === 3 ? raw.v : 1,
    state: oneOf(STATES, raw.state, "live"),
    theme: oneOf(THEMES, raw.theme, "system"),
  }
}

export const Route = createFileRoute("/prototypes/shell")({
  validateSearch: search,
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound({ routeId: rootRouteId })
  },
  head: () =>
    import.meta.env.DEV
      ? {
          meta: [{ title: "Shell prototype · Driftnet" }],
          links: [
            pickerCss,
            fontsCss,
            chromeCss,
            reefCss,
            lanternCss,
            mosaicCss,
          ].map((href) => ({
            rel: "stylesheet",
            href,
          })),
        }
      : {},
  component: import.meta.env.DEV ? ShellPage : () => null,
})

function ShellPage() {
  const { v, state, theme } = Route.useSearch()
  const navigate = useNavigate({ from: "/prototypes/shell" })
  return (
    <ShellPrototype
      v={v}
      demo={state}
      theme={theme}
      onSelect={(next) =>
        void navigate({
          search: (previous) => ({ ...previous, v: next }),
          replace: true,
        })
      }
    />
  )
}
