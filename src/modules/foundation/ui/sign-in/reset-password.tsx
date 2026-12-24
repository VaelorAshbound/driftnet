import { useEffect } from "react"
import { buttonVariants } from "#/components/ui/button"
import { Field, FieldLabel } from "#/components/ui/field"
import { cn } from "#/lib/utils"
import { focusField } from "../form"
import { PasswordInput } from "../password-input"
import { useAttempts } from "../use-attempts"
import { SignedOutFrame } from "./frame"
import { resetFlow } from "./link-flows"
import { Problem, Submit, Title } from "./parts"
import { useLinkToken } from "./use-link-token"

/** Where the link of a forgotten password leads (DN-19). */
export function ResetPassword({ onSaved }: { onSaved: () => void }) {
  const token = useLinkToken()
  const { flow, state } = useAttempts(() =>
    resetFlow(onSaved, () => document.activeElement?.id)
  )
  const { problem, expired, busy } = state
  useEffect(() => focusField(problem, document), [problem])

  if (token === "" || (token && token === expired))
    return (
      <SignedOutFrame>
        <Expired />
      </SignedOutFrame>
    )
  // No key by the token: that is unknown until the page wakes up, and what
  // was typed before would go with the old form.
  return (
    <SignedOutFrame>
      <div className="flex flex-col gap-1.5">
        <Title>Set a new password</Title>
        <p id="password-hint" className="text-body text-muted-foreground">
          At least 12 characters. You’ll be signed out everywhere.
        </p>
      </div>
      <form
        method="post"
        noValidate
        onSubmit={flow.onSubmit}
        className="flex flex-col gap-5"
      >
        <Field>
          <FieldLabel htmlFor="new-password">New password</FieldLabel>
          <PasswordInput
            id="new-password"
            name="new-password"
            autoComplete="new-password"
            busy={busy}
            aria-invalid={problem !== null}
            aria-describedby={problem ? "password-error" : "password-hint"}
          />
          <Problem
            id="password-error"
            field="password"
            aloud={
              problem?.aloud ? { field: "password", nth: problem.nth } : null
            }
          >
            {problem?.text}
          </Problem>
        </Field>
        <Submit state={state}>Save password</Submit>
      </form>
    </SignedOutFrame>
  )
}

/** The focus goes to its title: the button that had it is gone. */
export function Expired() {
  useEffect(() => focusField({ field: "sign-in-title" }, document), [])
  return (
    <>
      <Title describedBy="expired-text">This link doesn’t work any more</Title>
      <p id="expired-text" className="text-body">
        A reset link works once, for 1 hour. If you just saved a new password,
        it counts: sign in with it.
      </p>
      <a href="/sign-in#forgot" className={cn(buttonVariants(), "w-full")}>
        Send a new link
      </a>
      <a
        href="/sign-in"
        className={cn(buttonVariants({ variant: "secondary" }), "w-full")}
      >
        Sign in
      </a>
    </>
  )
}
