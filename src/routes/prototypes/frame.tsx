// DN-12 run 1: the frame around every screen (the /prototype skill).
// Dev only, like ./shell.tsx: in a production build beforeLoad answers 404
// and the component and its styles are dropped (e2e/prototype.spec.ts).
//   ?v=1..4                        Rail, Sidebar, Dock, Columns (wide screens)
//   ?screen=today|leads|approve|inbox|deals|more|settings|sessions|
//           notifications|jobs|costs|missing
//   ?state=live|loading|offline|error
//   ?theme=system|light|dark
import {
  createFileRoute,
  notFound,
  rootRouteId,
  useNavigate,
} from "@tanstack/react-router"
import { Frame, type Nav, type Screen } from "./-shell/frame"
import frameCss from "./-shell/frame.css?url"
import { Harness } from "./-shell/harness"
import pickerCss from "./-shell/picker.css?url"
import stageCss from "./-shell/stage.css?url"

// Linked by source path, never imported (see ./shell.tsx).
const fontsCss = "/src/routes/prototypes/-shell/fonts.css"

// Plain parsing, not Zod (see ./shell.tsx).
const SCREENS = [
  "today",
  "leads",
  "approve",
  "inbox",
  "deals",
  "more",
  "settings",
  "sessions",
  "notifications",
  "jobs",
  "costs",
  "missing",
] as const satisfies readonly Screen[]
const STATES = ["live", "loading", "offline", "error"] as const
const THEMES = ["system", "light", "dark"] as const
const NAVS: readonly Nav[] = ["rail", "sidebar", "dock", "columns"]
const NAMES = ["Rail", "Sidebar", "Dock", "Columns"]

function oneOf<T extends string>(
  allowed: readonly T[],
  value: unknown,
  fallback: T
): T {
  return allowed.find((item) => item === value) ?? fallback
}
function search(raw: Record<string, unknown>) {
  return {
    // Columns won run 1; later runs open on it.
    v: raw.v === 1 || raw.v === 2 || raw.v === 3 ? raw.v : 4,
    // A screen the app doesn't have is the not-found state.
    screen:
      raw.screen === undefined
        ? "today"
        : oneOf(SCREENS, raw.screen, "missing"),
    state: oneOf(STATES, raw.state, "live"),
    theme: oneOf(THEMES, raw.theme, "system"),
  }
}

export const Route = createFileRoute("/prototypes/frame")({
  validateSearch: search,
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound({ routeId: rootRouteId })
  },
  head: () =>
    import.meta.env.DEV
      ? {
          meta: [{ title: "Frame prototype · Driftnet" }],
          links: [fontsCss, pickerCss, stageCss, frameCss].map((href) => ({
            rel: "stylesheet",
            href,
          })),
        }
      : {},
  component: import.meta.env.DEV ? FramePage : () => null,
})

function FramePage() {
  const { v, screen, state, theme } = Route.useSearch()
  const navigate = useNavigate({ from: "/prototypes/frame" })
  return (
    <Harness
      names={NAMES}
      v={v}
      onSelect={(next) =>
        void navigate({
          search: (previous) => ({ ...previous, v: next }),
          replace: true,
        })
      }
    >
      {(key) => (
        <Frame
          key={`${key}-${state}`}
          nav={NAVS[v - 1] ?? "rail"}
          theme={theme}
          state={state}
          screen={screen}
          onScreen={(next) => {
            // Run 4 designed Jobs and Costs: they open its prototype.
            if (next === "jobs" || next === "costs" || next === "engine") {
              void navigate({
                to: "/prototypes/engine",
                search: {
                  v: 1,
                  page: next === "costs" ? "costs" : "jobs",
                  state: "ready",
                  theme,
                },
              })
              return
            }
            void navigate({
              search: (previous) => ({ ...previous, screen: next }),
              replace: true,
            })
          }}
        />
      )}
    </Harness>
  )
}
