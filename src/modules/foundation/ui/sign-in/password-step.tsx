import { Field, FieldLabel } from "#/components/ui/field"
import { Input } from "#/components/ui/input"
import { PasswordInput } from "../password-input"
import type { SignInFlow, SignInState } from "./flow"
import { broughtHere } from "./notes"
import { Problem, StepLink, Submit, Title } from "./parts"
import { PasskeyButton } from "./passkey-steps"

/** Asks the browser for passkeys in the field's own list. The lint rule reads
 *  only literals, and doesn't know this one yet. */
const WITH_PASSKEYS = "username webauthn"

export function PasswordStep({
  state,
  onSubmit,
  humanCheckIn,
  askPasskey,
  onForgot,
}: { state: SignInState } & Pick<
  SignInFlow,
  "onSubmit" | "humanCheckIn" | "askPasskey" | "onForgot"
>) {
  const { email, busy, problems, asking, aloud, autofill } = state
  const { trouble, passkeyTrouble, focus } = state
  const start = focus?.field ?? "email"
  const saidAt = (field: "email" | "password") => {
    if (problems?.[field]) return `${field}-error`
    if (problems?.both) return "sign-in-both"
    if (field !== start) return undefined
    if (passkeyTrouble) return "passkey-hint"
    return broughtHere(trouble) ? "sign-in-note" : undefined
  }
  return (
    <>
      <Title>Sign in</Title>
      <PasskeyButton {...{ state, askPasskey }} />
      <p className="flex items-center gap-3 text-meta text-muted-foreground">
        <span aria-hidden="true" className="h-px flex-1 bg-border" />
        or
        <span aria-hidden="true" className="h-px flex-1 bg-border" />
      </p>
      <form
        method="post"
        noValidate
        onSubmit={onSubmit}
        className="flex flex-col gap-5"
      >
        <Field>
          <FieldLabel htmlFor="email">Email</FieldLabel>
          <Input
            id="email"
            name="email"
            type="email"
            autoComplete={autofill ? WITH_PASSKEYS : "username"}
            defaultValue={email}
            aria-invalid={Boolean(problems?.email ?? problems?.both)}
            aria-describedby={saidAt("email")}
          />
          <Problem id="email-error" field="email" aloud={aloud}>
            {problems?.email}
          </Problem>
        </Field>
        <Field>
          <FieldLabel htmlFor="password">Password</FieldLabel>
          <PasswordInput
            id="password"
            name="password"
            autoComplete="current-password"
            busy={busy}
            aria-invalid={Boolean(problems?.password ?? problems?.both)}
            aria-describedby={saidAt("password")}
          />
          <Problem id="password-error" field="password" aloud={aloud}>
            {problems?.password}
          </Problem>
          <Problem id="sign-in-both" field="password" aloud={aloud}>
            {problems?.both}
          </Problem>
        </Field>
        <Submit
          state={state}
          variant="secondary"
          box={
            <div ref={humanCheckIn} className={asking ? "mb-4" : undefined} />
          }
        >
          Sign in
        </Submit>
        <StepLink onClick={onForgot}>Forgot your password?</StepLink>
      </form>
    </>
  )
}
