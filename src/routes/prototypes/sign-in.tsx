// DN-12 run 2: sign-in (the /prototype skill). Dev only, like ./frame.tsx:
// in a production build beforeLoad answers 404 and the component and its
// styles are dropped (e2e/prototype.spec.ts).
//   ?v=1..3      Touch, One field, Both (chosen; the default)
//   ?state=ready|waiting|cancelled|nopasskey|password|code|backup|wrong|
//          wrongcode|limited|check|offline|forgot|sent|reset|expired|
//          signedout|nudge
//   ?theme=system|light|dark
// In the flow: the password "wrong" shows wrong details, the code 000000
// doesn't work, Escape cancels the passkey prompt. Success opens Today in
// the frame prototype.
import {
  createFileRoute,
  notFound,
  rootRouteId,
  useNavigate,
} from "@tanstack/react-router"
import { Harness } from "./-shell/harness"
import pickerCss from "./-shell/picker.css?url"
import { SignIn, type Flow, type SignInState } from "./-shell/sign-in"
import signInCss from "./-shell/sign-in.css?url"
import stageCss from "./-shell/stage.css?url"

// Linked by source path, never imported (see ./shell.tsx).
const fontsCss = "/src/routes/prototypes/-shell/fonts.css"

// Plain parsing, not Zod (see ./shell.tsx).
const STATES = [
  "ready",
  "waiting",
  "cancelled",
  "nopasskey",
  "password",
  "code",
  "backup",
  "wrong",
  "wrongcode",
  "limited",
  "check",
  "offline",
  "forgot",
  "sent",
  "reset",
  "expired",
  "signedout",
  "nudge",
] as const satisfies readonly SignInState[]
const THEMES = ["system", "light", "dark"] as const
const FLOWS: readonly Flow[] = ["touch", "field", "both"]
const NAMES = ["Touch", "One field", "Both"]

function oneOf<T extends string>(
  allowed: readonly T[],
  value: unknown,
  fallback: T
): T {
  return allowed.find((item) => item === value) ?? fallback
}
function search(raw: Record<string, unknown>) {
  return {
    v: raw.v === 1 || raw.v === 2 ? raw.v : 3,
    state: oneOf(STATES, raw.state, "ready"),
    theme: oneOf(THEMES, raw.theme, "system"),
  }
}

export const Route = createFileRoute("/prototypes/sign-in")({
  validateSearch: search,
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound({ routeId: rootRouteId })
  },
  head: () =>
    import.meta.env.DEV
      ? {
          meta: [{ title: "Sign-in prototype · Driftnet" }],
          links: [fontsCss, pickerCss, stageCss, signInCss].map((href) => ({
            rel: "stylesheet",
            href,
          })),
        }
      : {},
  component: import.meta.env.DEV ? SignInPage : () => null,
})

function SignInPage() {
  const { v, state, theme } = Route.useSearch()
  const navigate = useNavigate({ from: "/prototypes/sign-in" })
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
        <SignIn
          key={`${key}-${state}`}
          flow={FLOWS[v - 1] ?? "touch"}
          theme={theme}
          state={state}
          onDone={() =>
            void navigate({
              to: "/prototypes/frame",
              search: { v: 4, screen: "today", state: "live", theme },
            })
          }
        />
      )}
    </Harness>
  )
}
