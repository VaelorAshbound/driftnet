// DN-12 run 3: the account pages (the /prototype skill), inside the run 1
// frame (Columns). Dev only, like ./frame.tsx: in a production build
// beforeLoad answers 404 and the component and its styles are dropped
// (e2e/prototype.spec.ts).
//   ?v=1..3      Settings: Drill in, Cards, One page
//   ?page=settings|devices|notifications
//   ?state=      settings: ready|loading|firstrun|editing|invalid|conflict|
//                  offline|error|nooffers|leaving
//                devices: ready|loading|alone|stale|codes|lowcodes|
//                  emailpending|wrongpassword|offline|error
//                notifications: ready|loading|notasked|blocked|unsupported|
//                  quiet|testfailed|conflict|offline|error
//   ?theme=system|light|dark
// In the flow: the password "wrong" is wrong; the Windows desktop was
// already signed out on the server.
import {
  createFileRoute,
  notFound,
  rootRouteId,
  useNavigate,
} from "@tanstack/react-router"
import { useCallback, useState } from "react"
import accountCss from "./-shell/account.css?url"
import { Dialog } from "./-shell/account-ui"
import { DevicesPage, type DevicesState } from "./-shell/devices"
import { Frame, type Screen } from "./-shell/frame"
import frameCss from "./-shell/frame.css?url"
import { Harness } from "./-shell/harness"
import { NotifyPage, type NotifyState } from "./-shell/notify"
import pickerCss from "./-shell/picker.css?url"
import { SettingsPage, type Model, type SettingsState } from "./-shell/settings"
import stageCss from "./-shell/stage.css?url"

// Linked by source path, never imported (see ./shell.tsx).
const fontsCss = "/src/routes/prototypes/-shell/fonts.css"

// Plain parsing, not Zod (see ./shell.tsx).
const PAGES = ["settings", "devices", "notifications"] as const
type PageId = (typeof PAGES)[number]
const SETTINGS = [
  "ready",
  "loading",
  "firstrun",
  "editing",
  "invalid",
  "conflict",
  "offline",
  "error",
  "nooffers",
  "leaving",
] as const satisfies readonly SettingsState[]
const DEVICES = [
  "ready",
  "loading",
  "alone",
  "stale",
  "codes",
  "lowcodes",
  "emailpending",
  "wrongpassword",
  "offline",
  "error",
] as const satisfies readonly DevicesState[]
const NOTIFY = [
  "ready",
  "loading",
  "notasked",
  "blocked",
  "unsupported",
  "quiet",
  "testfailed",
  "conflict",
  "offline",
  "error",
] as const satisfies readonly NotifyState[]
const STATES = [...new Set<string>([...SETTINGS, ...DEVICES, ...NOTIFY])]
const THEMES = ["system", "light", "dark"] as const
const MODELS: readonly Model[] = ["drill", "cards", "page"]
const NAMES = ["Drill in", "Cards", "One page"]
const SCREEN: Record<PageId, Screen> = {
  settings: "settings",
  devices: "sessions",
  notifications: "notifications",
}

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
    page: oneOf(PAGES, raw.page, "settings"),
    state: oneOf(STATES, raw.state, "ready"),
    theme: oneOf(THEMES, raw.theme, "system"),
  }
}

export const Route = createFileRoute("/prototypes/account")({
  validateSearch: search,
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound({ routeId: rootRouteId })
  },
  head: () =>
    import.meta.env.DEV
      ? {
          meta: [{ title: "Account prototype · Driftnet" }],
          links: [fontsCss, pickerCss, stageCss, frameCss, accountCss].map(
            (href) => ({ rel: "stylesheet", href })
          ),
        }
      : {},
  component: import.meta.env.DEV ? AccountPage : () => null,
})

function pageOf(screen: Screen): PageId | null {
  const found = PAGES.find((page) => SCREEN[page] === screen)
  return found ?? null
}

function AccountPage() {
  const { v, page, state, theme } = Route.useSearch()
  const navigate = useNavigate({ from: "/prototypes/account" })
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
        <Account
          key={`${key}-${state}`}
          model={MODELS[v - 1] ?? "drill"}
          page={page}
          state={state}
          theme={theme}
          onPage={(next) =>
            void navigate({
              search: (previous) => ({
                ...previous,
                page: next,
                state: "ready",
              }),
              replace: true,
            })
          }
          onElsewhere={(screen) => {
            if (
              screen === "jobs" ||
              screen === "costs" ||
              screen === "engine"
            ) {
              void navigate({
                to: "/prototypes/engine",
                search: {
                  v: 1,
                  page: screen === "costs" ? "costs" : "jobs",
                  state: "ready",
                  theme,
                },
              })
              return
            }
            void navigate({
              to: "/prototypes/frame",
              search: { v: 4, screen, state: "live", theme },
            })
          }}
          onSignedOut={() =>
            void navigate({
              to: "/prototypes/sign-in",
              search: { v: 3, state: "ready", theme },
            })
          }
        />
      )}
    </Harness>
  )
}

function Account({
  model,
  page,
  state,
  theme,
  onPage,
  onElsewhere,
  onSignedOut,
}: {
  model: Model
  page: PageId
  state: string
  theme: (typeof THEMES)[number]
  onPage: (page: PageId) => void
  onElsewhere: (screen: Screen) => void
  onSignedOut: () => void
}) {
  // Unsaved Settings changes: leaving the page asks first.
  const [dirty, setDirty] = useState(false)
  const onDirty = useCallback((value: boolean) => setDirty(value), [])
  const [pending, setPending] = useState<Screen | null>(
    page === "settings" && state === "leaving" ? "more" : null
  )
  const go = (screen: Screen) => {
    const next = pageOf(screen)
    if (next === page) return
    if (page === "settings" && (dirty || state === "leaving")) {
      setPending(screen)
      return
    }
    leave(screen)
  }
  const leave = (screen: Screen) => {
    const next = pageOf(screen)
    if (next) onPage(next)
    else onElsewhere(screen)
  }
  let body = null
  if (page === "settings")
    body = (
      <SettingsPage
        model={model}
        state={oneOf(SETTINGS, state, "ready")}
        onDirty={onDirty}
      />
    )
  if (page === "devices")
    body = (
      <DevicesPage
        state={oneOf(DEVICES, state, "ready")}
        onSignOutHere={onSignedOut}
      />
    )
  if (page === "notifications")
    body = (
      <NotifyPage
        state={oneOf(NOTIFY, state, "ready")}
        onSchedule={() => go("settings")}
      />
    )
  return (
    <Frame
      nav="columns"
      theme={theme}
      state={state === "offline" ? "offline" : "live"}
      screen={SCREEN[page]}
      onScreen={go}
      page={
        <>
          {body}
          <Dialog
            open={pending !== null}
            title="Leave without saving?"
            onClose={() => setPending(null)}
          >
            <p className="t-body">
              Your Settings changes aren&rsquo;t saved yet.
            </p>
            <div className="a-dialog-actions">
              <button
                type="button"
                className="s-btn s-btn-quiet"
                onClick={() => {
                  const screen = pending
                  setPending(null)
                  if (screen) leave(screen)
                }}
              >
                Discard changes
              </button>
              <button
                type="button"
                className="s-btn s-btn-main"
                onClick={() => setPending(null)}
              >
                Keep editing
              </button>
            </div>
          </Dialog>
        </>
      }
    />
  )
}
