// DN-12 run 4: the Engine pages, Jobs and Costs (the /prototype skill),
// inside the run 1 frame (Columns). Dev only, like ./account.tsx: in a
// production build beforeLoad answers 404 and the component and its styles
// are dropped (e2e/prototype.spec.ts).
//   ?v=1..3      Feed, Per job, Engine
//   ?page=jobs|run|costs (Engine adds engine; more is the More hub)
//   ?state=      jobs: ready|loading|empty|live|noresults|conflict|offline|
//                  error
//                run: failed|push|done|running|conflict|offline
//                costs: ready|loading|nocap|near|reached|cap|below|conflict|
//                  lastmonth|offline|error
//                engine: ready|loading|empty|nocap|reached|offline|error
//   ?theme=system|light|dark
// In the flow: retrying the failed "Check job boards" run with
// state=conflict finds it already restarted; saving the cap with
// state=conflict meets $80 from another device.
import {
  createFileRoute,
  notFound,
  rootRouteId,
  useNavigate,
} from "@tanstack/react-router"
import accountCss from "./-shell/account.css?url"
import engineCss from "./-shell/engine.css?url"
import { EngineScreen, type Variant } from "./-shell/engine-views"
import { Frame, type Screen } from "./-shell/frame"
import frameCss from "./-shell/frame.css?url"
import { Harness } from "./-shell/harness"
import pickerCss from "./-shell/picker.css?url"
import stageCss from "./-shell/stage.css?url"

// Linked by source path, never imported (see ./shell.tsx).
const fontsCss = "/src/routes/prototypes/-shell/fonts.css"

// Plain parsing, not Zod (see ./shell.tsx).
const PAGES = ["jobs", "run", "costs", "engine", "more"] as const
type PageId = (typeof PAGES)[number]
const STATES = [
  "ready",
  "loading",
  "empty",
  "live",
  "noresults",
  "conflict",
  "offline",
  "error",
  "failed",
  "push",
  "done",
  "running",
  "nocap",
  "near",
  "reached",
  "cap",
  "below",
  "lastmonth",
] as const
const THEMES = ["system", "light", "dark"] as const
const VARIANTS: readonly Variant[] = ["feed", "perjob", "engine"]
const NAMES = ["Feed", "Per job", "Engine"]

function oneOf<T extends string>(
  allowed: readonly T[],
  value: unknown,
  fallback: T
): T {
  return allowed.find((item) => item === value) ?? fallback
}
function search(raw: Record<string, unknown>) {
  const v = raw.v === 2 || raw.v === 3 ? raw.v : 1
  const page = oneOf(PAGES, raw.page, v === 3 ? "engine" : "jobs")
  return {
    v,
    // Engine is variant 3's page; the others open on Jobs instead.
    page: page === "engine" && v !== 3 ? "jobs" : page,
    state: oneOf(STATES, raw.state, page === "run" ? "failed" : "ready"),
    theme: oneOf(THEMES, raw.theme, "system"),
  }
}

export const Route = createFileRoute("/prototypes/engine")({
  validateSearch: search,
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound({ routeId: rootRouteId })
  },
  head: () =>
    import.meta.env.DEV
      ? {
          meta: [{ title: "Engine prototype · Driftnet" }],
          links: [
            fontsCss,
            pickerCss,
            stageCss,
            frameCss,
            accountCss,
            engineCss,
          ].map((href) => ({ rel: "stylesheet", href })),
        }
      : {},
  component: import.meta.env.DEV ? EnginePrototype : () => null,
})

function screenOf(page: PageId): Screen {
  if (page === "more") return "more"
  if (page === "engine") return "engine"
  if (page === "costs") return "costs"
  return "jobs"
}

function EnginePrototype() {
  const { v, page, state, theme } = Route.useSearch()
  const navigate = useNavigate({ from: "/prototypes/engine" })
  const variant = VARIANTS[v - 1] ?? "feed"
  const go = (next: PageId) =>
    void navigate({
      search: (previous) => ({ ...previous, page: next, state: "ready" }),
      replace: true,
    })
  const onScreen = (screen: Screen) => {
    if (screen === "more") return go("more")
    if (screen === "jobs" || screen === "costs") return go(screen)
    if (screen === "engine") return go("engine")
    if (
      screen === "settings" ||
      screen === "sessions" ||
      screen === "notifications"
    )
      return void navigate({
        to: "/prototypes/account",
        search: {
          v: 1,
          page: screen === "sessions" ? "devices" : screen,
          state: "ready",
          theme,
        },
      })
    void navigate({
      to: "/prototypes/frame",
      search: { v: 4, screen, state: "live", theme },
    })
  }
  return (
    <Harness
      names={NAMES}
      v={v}
      onSelect={(next) =>
        void navigate({
          search: (previous) => ({
            ...previous,
            v: next,
            page: next === 3 ? "engine" : "jobs",
            state: "ready",
          }),
          replace: true,
        })
      }
    >
      {(key) => (
        <Frame
          key={`${key}-${state}`}
          nav="columns"
          theme={theme}
          state={state === "offline" ? "offline" : "live"}
          screen={screenOf(page)}
          onScreen={onScreen}
          engine={variant === "engine"}
          page={
            page === "more" ? undefined : (
              <EngineScreen
                key={page}
                variant={variant}
                page={page}
                state={state}
                onPage={(next) => go(next)}
              />
            )
          }
        />
      )}
    </Harness>
  )
}
