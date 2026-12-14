// DN-11: the design prototype for the app shell (the /prototype skill).
// Dev only: in a production build beforeLoad answers 404 and the component
// and its styles are dropped (e2e/prototype.spec.ts checks). The variants
// live in ./-shell (the "-" keeps them out of the route tree).
//   ?v=1..4                   which typeface (step 2: A to D)
//   ?accent=1..4              which accent colour (step 2)
//   ?state=live|empty|loading the Today screen's content (unused in step 1)
//   ?theme=system|light|dark  the color scheme
//   ?fps=1                    a readout for the real phone: frame rate and
//                             what the wallpaper did
import {
  createFileRoute,
  notFound,
  rootRouteId,
  useNavigate,
} from "@tanstack/react-router"
import { Fps } from "./-shell/fps"
import { ShellPrototype } from "./-shell/harness"
import pickerCss from "./-shell/picker.css?url"
import stageCss from "./-shell/stage.css?url"
import type { Accent } from "./-shell/types"

// The fonts are linked by source path, never imported: an imported font is
// copied into the build even though this route's code is dropped, and the
// service worker would precache it (e2e/prototype.spec.ts checks).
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
function accentOf(raw: unknown): Accent {
  if (raw === 2) return 2
  if (raw === 3) return 3
  if (raw === 4) return 4
  return 1
}
function search(raw: Record<string, unknown>) {
  return {
    v: raw.v === 2 || raw.v === 3 || raw.v === 4 ? raw.v : 1,
    accent: accentOf(raw.accent),
    state: oneOf(STATES, raw.state, "live"),
    theme: oneOf(THEMES, raw.theme, "system"),
    fps: raw.fps === 1 || raw.fps === true ? 1 : 0,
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
          links: [fontsCss, pickerCss, stageCss].map((href) => ({
            rel: "stylesheet",
            href,
          })),
        }
      : {},
  component: import.meta.env.DEV ? ShellPage : () => null,
})

function ShellPage() {
  const { v, accent, state, theme, fps } = Route.useSearch()
  const navigate = useNavigate({ from: "/prototypes/shell" })
  return (
    <>
      {fps === 1 ? <Fps /> : null}
      <ShellPrototype
        v={v}
        demo={state}
        theme={theme}
        accent={accent}
        onAccent={(next) =>
          void navigate({
            search: (previous) => ({ ...previous, accent: next }),
            replace: true,
          })
        }
        onSelect={(next) =>
          void navigate({
            search: (previous) => ({ ...previous, v: next }),
            replace: true,
          })
        }
      />
    </>
  )
}
