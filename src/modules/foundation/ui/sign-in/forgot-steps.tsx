import { Field, FieldLabel } from "#/components/ui/field"
import { Input } from "#/components/ui/input"
import type { SignInFlow, SignInState } from "./flow"
import { Problem, StepLink, Submit, Title } from "./parts"

/** A new password for who forgot it (DN-19): asks for the email. */
export function ForgotStep({
  state,
  onSubmit,
  humanCheckIn,
}: { state: SignInState } & Pick<SignInFlow, "onSubmit" | "humanCheckIn">) {
  const { email, problems, asking, aloud } = state
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <Title>Forgot your password?</Title>
        <p id="forgot-text" className="text-body text-muted-foreground">
          We’ll mail you a link to set a new one. You still need your
          authenticator app or a backup code to sign in.
        </p>
      </div>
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
            autoComplete="username"
            defaultValue={email}
            aria-invalid={problems?.email !== undefined}
            aria-describedby={problems?.email ? "email-error" : "forgot-text"}
          />
          <Problem id="email-error" field="email" aloud={aloud}>
            {problems?.email}
          </Problem>
        </Field>
        <Submit
          state={state}
          box={
            <div ref={humanCheckIn} className={asking ? "mb-4" : undefined} />
          }
        >
          Send the link
        </Submit>
      </form>
    </>
  )
}

/** The same whoever's email it was. */
export const SentStep = ({ go }: Pick<SignInFlow, "go">) => (
  <>
    <Title describedBy="sent-text">Check your inbox</Title>
    <div id="sent-text" className="flex flex-col gap-3 text-body">
      <p>
        If that’s your email, a reset link is on its way. It works once, for 1
        hour.
      </p>
      <p className="text-muted-foreground">
        Nothing after a few minutes? Look in the spam folder too.
      </p>
    </div>
    <StepLink onClick={() => go("forgot")}>Send another link</StepLink>
  </>
)
