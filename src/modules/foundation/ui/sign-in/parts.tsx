// The small parts of the sign-in screen's steps (DN-17).
import {
  ClockIcon,
  FingerprintIcon,
  ShieldCheckIcon,
  WarningCircleIcon,
  WifiSlashIcon,
} from "@phosphor-icons/react"
import { useHydrated } from "@tanstack/react-router"
import type { ComponentProps, ReactNode } from "react"
import { Button } from "#/components/ui/button"
import { FieldError } from "#/components/ui/field"
import { Spinner } from "#/components/ui/spinner"
import type { FieldName, SignInState } from "./flow"
import { doing, type Note, noteFor } from "./notes"

const ICONS = {
  offline: WifiSlashIcon,
  wait: ClockIcon,
  check: ShieldCheckIcon,
  passkey: FingerprintIcon,
  warning: WarningCircleIcon,
}

/** Takes the focus on a step without a field, so that it is read from the
 *  start: `describedBy` is what comes next. No ring, it is no control. */
export const Title = ({
  describedBy,
  children,
}: {
  describedBy?: string
  children: ReactNode
}) => (
  <h1
    id="sign-in-title"
    tabIndex={-1}
    aria-describedby={describedBy}
    className="text-title text-balance outline-none"
  >
    {children}
  </h1>
)

/** Goes to another step, never away from the page. */
export const StepLink = (
  props: Pick<ComponentProps<typeof Button>, "onClick" | "children">
) => <Button type="button" variant="link" size="sm" {...props} />

/**
 * What is wrong with a field, said once: as its description when the focus
 * gets there, or as an alert when it is there already.
 */
export function Problem({
  field,
  aloud,
  ...props
}: {
  field: FieldName
  aloud: SignInState["aloud"]
} & Pick<ComponentProps<typeof FieldError>, "id" | "children">) {
  const nth = aloud?.field === field ? aloud.nth : undefined
  return <FieldError key={nth} role={nth ? "alert" : undefined} {...props} />
}

export function InTheWay({ id, icon, text }: Note & { id: string }) {
  const Icon = ICONS[icon]
  return (
    <span
      id={id}
      className="flex gap-2.5 rounded-lg bg-secondary px-3.5 py-3 text-meta text-foreground"
    >
      <Icon aria-hidden="true" className="size-5 shrink-0" />
      {text}
    </span>
  )
}

/** What the end of a form has to know. */
export type Trying = Pick<
  SignInState,
  "busy" | "offline" | "minutes" | "asking" | "trouble"
> & { step?: string }

/** What is in the way. Its place is always there, so its words are heard when
 *  they come, and so is that a try is on its way: the spinner keeps quiet. */
export function Notice({ state }: { state: Trying }) {
  const note = noteFor(state)
  return (
    <output className="block has-[#sign-in-note]:mb-4">
      {note ? <InTheWay id="sign-in-note" {...note} /> : null}
      {state.busy && !note ? (
        <span className="sr-only">{doing(state.step).now}…</span>
      ) : null}
    </output>
  )
}

/**
 * The end of each step's form: what is in the way, then the button. The
 * button keeps your focus while it is off, and works only once the page
 * does: until then the browser itself would send the form.
 */
export function Submit({
  state,
  children,
  box,
  variant,
}: {
  state: Trying
  children: ReactNode
  /** Between the two: Turnstile's own box. */
  box?: ReactNode
} & Pick<ComponentProps<typeof Button>, "variant">) {
  const hydrated = useHydrated()
  const note = noteFor(state)
  return (
    <div>
      <noscript>
        <p className="mb-4 text-meta">
          {`${doing(state.step).needs} needs JavaScript. Turn it on, then reload the page.`}
        </p>
      </noscript>
      <Notice state={state} />
      {box}
      <Button
        type="submit"
        variant={variant}
        className="w-full"
        disabled={!hydrated || state.busy || note?.off === true}
        focusableWhenDisabled={hydrated}
        aria-describedby={note ? "sign-in-note" : undefined}
      >
        {state.busy ? (
          <Spinner aria-live="off" aria-label={doing(state.step).now} />
        ) : null}
        {children}
      </Button>
    </div>
  )
}
