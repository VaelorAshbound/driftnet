import { CodeInput } from "#/components/ui/code-input"
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from "#/components/ui/field"
import { Input } from "#/components/ui/input"
import type { SignInFlow, SignInState } from "./flow"
import { StepLink, Submit, Title } from "./parts"

const WORDS = {
  code: {
    title: "Enter the 6-digit code",
    from: "From the authenticator app on your phone.",
    label: "Code",
    other: "Use a backup code instead",
  },
  backup: {
    title: "Use a backup code",
    from: "One of the codes you saved when you set up two-factor. Each works once.",
    label: "Backup code",
    other: "Use the 6-digit code instead",
  },
}

/** The second step: the app's code, or one of the ten kept for a lost phone. */
export function CodeStep({
  step,
  state,
  onSubmit,
  go,
}: {
  step: keyof typeof WORDS
  state: SignInState
} & Pick<SignInFlow, "onSubmit" | "go">) {
  const words = WORDS[step]
  const problem = state.problems?.code
  const props = {
    id: "code",
    name: "code",
    "aria-invalid": problem !== undefined,
    "aria-describedby": problem ? "code-error" : "code-from",
  }
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <Title>{words.title}</Title>
        <p id="code-from" className="text-body text-muted-foreground">
          {words.from}
        </p>
      </div>
      <form
        method="post"
        noValidate
        onSubmit={onSubmit}
        className="flex flex-col gap-5"
      >
        <Field>
          <FieldLabel htmlFor="code">{words.label}</FieldLabel>
          {step === "code" ? (
            <CodeInput {...props} />
          ) : (
            <Input
              {...props}
              type="text"
              autoComplete="one-time-code"
              autoCapitalize="none"
              spellCheck={false}
            />
          )}
          <FieldError id="code-error" role={undefined}>
            {problem}
          </FieldError>
        </Field>
        {step === "code" ? (
          <div className="grid grid-cols-[auto_1fr] gap-x-3">
            <input
              type="checkbox"
              id="trust"
              name="trustDevice"
              aria-describedby="trust-hint"
              className="size-6 accent-brand"
            />
            <label htmlFor="trust" className="text-label leading-6">
              Trust this device for 30 days
            </label>
            <FieldDescription id="trust-hint" className="col-start-2 mt-0.5">
              No code on this device until then. Each sign-in starts the 30 days
              again.
            </FieldDescription>
          </div>
        ) : null}
        <Submit state={state}>Verify</Submit>
      </form>
      <StepLink onClick={() => go(step === "code" ? "backup" : "code")}>
        {words.other}
      </StepLink>
    </>
  )
}
