// What the forms in the cards of Sign-in and devices share (DN-19).
import type { ReactNode } from "react"
import { Button } from "#/components/ui/button"
import { Field, FieldError, FieldLabel } from "#/components/ui/field"
import { Spinner } from "#/components/ui/spinner"
import { PasswordInput } from "../password-input"
import type { AccountState } from "./account-page"
import { OFFLINE_WHY } from "./passkeys-flow"

/** What a field needs to say what is wrong with it. */
export function aboutField(id: string, { problems }: AccountState) {
  const text = problems?.texts[id]
  return {
    invalid: {
      "aria-invalid": text !== undefined,
      "aria-describedby": text ? `${id}-error` : undefined,
    },
    // Said once: as the field's description when the focus gets there, or as
    // an alert when it is there already.
    error: (
      <FieldError
        key={problems?.nth}
        id={`${id}-error`}
        role={text && problems?.aloud === id ? "alert" : undefined}
      >
        {text}
      </FieldError>
    ),
  }
}

export function PasswordField({
  id,
  label,
  kind,
  hint,
  state,
}: {
  id: string
  label: string
  kind: "current" | "new"
  hint?: string
  state: AccountState
}) {
  const { invalid, error } = aboutField(id, state)
  const hintId = hint && `${id}-hint`
  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <PasswordInput
        {...invalid}
        id={id}
        name={id}
        of={label.toLowerCase()}
        autoComplete={`${kind}-password`}
        busy={state.busy !== null}
        aria-describedby={invalid["aria-describedby"] ?? hintId}
      />
      {hint && !invalid["aria-invalid"] ? (
        <p id={hintId} className="text-meta text-muted-foreground">
          {hint}
        </p>
      ) : null}
      {error}
    </Field>
  )
}

/** Tells a password manager whose password it is. */
export const WhoseAccount = ({ state }: { state: AccountState }) => (
  <input
    type="email"
    name="username"
    autoComplete="username"
    value={state.account?.email ?? ""}
    readOnly
    hidden
  />
)

/** The two ends of a form. `id`: what the store calls the first. */
export function FormEnd({
  id,
  doing,
  state,
  onCancel,
  children,
}: {
  id: string
  /** What it is at, for a screen reader. */
  doing: string
  state: AccountState
  onCancel: () => void
  children: ReactNode
}) {
  const { busy, offline } = state
  return (
    <div className="flex flex-col gap-3 sm:flex-row">
      <Button
        type="submit"
        disabled={offline || busy !== null}
        focusableWhenDisabled
        aria-describedby={offline ? OFFLINE_WHY : undefined}
      >
        {busy === id ? <Spinner aria-label={doing} /> : null}
        {children}
      </Button>
      <Button
        type="button"
        variant="secondary"
        disabled={busy !== null}
        focusableWhenDisabled
        onClick={onCancel}
      >
        Cancel
      </Button>
    </div>
  )
}

/** Opens a card's form, or does its one thing. */
export function CardButton({
  id,
  doing,
  state,
  onClick,
  children,
}: {
  id: string
  doing?: string
  state: AccountState
  onClick: () => void
  children: ReactNode
}) {
  const { busy, offline } = state
  return (
    <Button
      id={id}
      type="button"
      variant="secondary"
      className="w-full sm:w-fit"
      disabled={offline || busy !== null}
      focusableWhenDisabled
      aria-describedby={offline ? OFFLINE_WHY : undefined}
      onClick={onClick}
    >
      {busy === id && doing ? <Spinner aria-label={doing} /> : null}
      {children}
    </Button>
  )
}
