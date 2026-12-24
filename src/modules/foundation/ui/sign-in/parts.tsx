// The small parts of the sign-in screen's steps (DN-17).
import {
  ClockIcon,
  ShieldCheckIcon,
  WarningCircleIcon,
  WifiSlashIcon,
} from "@phosphor-icons/react"
import { useHydrated } from "@tanstack/react-router"
import type { ComponentProps, ReactNode } from "react"
import { Button } from "#/components/ui/button"
import { Spinner } from "#/components/ui/spinner"
import type { SignInState } from "./flow"
import { type Note, noteFor } from "./notes"

const ICONS = {
  offline: WifiSlashIcon,
  wait: ClockIcon,
  check: ShieldCheckIcon,
  warning: WarningCircleIcon,
}

export const Title = ({ children }: { children: ReactNode }) => (
  <h1 id="sign-in-title" className="text-title text-balance">
    {children}
  </h1>
)

/** Goes to another step, never away from the page. */
export const StepLink = (
  props: Pick<ComponentProps<typeof Button>, "onClick" | "children">
) => <Button type="button" variant="link" size="sm" {...props} />

function InTheWay({ icon, text }: Note) {
  const Icon = ICONS[icon]
  return (
    <span
      id="sign-in-note"
      className="mb-4 flex gap-2.5 rounded-lg bg-secondary px-3.5 py-3 text-meta text-foreground"
    >
      <Icon aria-hidden="true" className="size-5 shrink-0" />
      {text}
    </span>
  )
}

/**
 * The end of each step's form: what is in the way, then the button. The
 * note's place is always there, so its words are heard when they come. The
 * button keeps your focus while it is off, and works only once the page
 * does: until then the browser itself would send the form.
 */
export function Submit({
  state,
  children,
  box,
}: {
  state: SignInState
  children: ReactNode
  /** Between the two: Turnstile's own box. */
  box?: ReactNode
}) {
  const hydrated = useHydrated()
  const note = noteFor(state)
  return (
    <div>
      <output className="block">{note ? <InTheWay {...note} /> : null}</output>
      {box}
      <Button
        type="submit"
        className="w-full"
        disabled={!hydrated || state.busy || note?.off === true}
        focusableWhenDisabled={hydrated}
        aria-describedby={note ? "sign-in-note" : undefined}
      >
        {state.busy ? <Spinner aria-label="Signing in" /> : null}
        {children}
      </Button>
    </div>
  )
}
