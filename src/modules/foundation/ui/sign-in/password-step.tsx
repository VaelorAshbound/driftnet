import { EyeIcon, EyeSlashIcon } from "@phosphor-icons/react"
import { useState } from "react"
import { Button } from "#/components/ui/button"
import { Field, FieldLabel } from "#/components/ui/field"
import { Input } from "#/components/ui/input"
import type { SignInFlow, SignInState } from "./flow"
import { broughtHere } from "./notes"
import { Problem, Submit, Title } from "./parts"

export function PasswordStep({
  state,
  onSubmit,
  humanCheckIn,
}: { state: SignInState } & Pick<SignInFlow, "onSubmit" | "humanCheckIn">) {
  const { email, busy, problems, asking, aloud, trouble, focus } = state
  const [wanted, setWanted] = useState(false)
  // Hidden again while it is on its way.
  const shown = wanted && !busy
  const start = focus?.field ?? "email"
  const saidAt = (field: "email" | "password") => {
    if (problems?.[field]) return `${field}-error`
    if (problems?.both) return "sign-in-both"
    return field === start && broughtHere(trouble) ? "sign-in-note" : undefined
  }
  return (
    <>
      <Title>Sign in</Title>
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
            aria-invalid={Boolean(problems?.email ?? problems?.both)}
            aria-describedby={saidAt("email")}
          />
          <Problem id="email-error" field="email" aloud={aloud}>
            {problems?.email}
          </Problem>
        </Field>
        <Field>
          <FieldLabel htmlFor="password">Password</FieldLabel>
          <div className="relative">
            <Input
              id="password"
              name="password"
              type={shown ? "text" : "password"}
              autoComplete="current-password"
              autoCapitalize="none"
              spellCheck={false}
              aria-invalid={Boolean(problems?.password ?? problems?.both)}
              aria-describedby={saidAt("password")}
              className="pr-14 [&::-ms-reveal]:hidden"
            />
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label="Show password"
              aria-pressed={shown}
              onClick={() => setWanted(!shown)}
              className="absolute top-0.5 right-0.5"
            >
              {shown ? <EyeSlashIcon /> : <EyeIcon />}
            </Button>
          </div>
          <Problem id="password-error" field="password" aloud={aloud}>
            {problems?.password}
          </Problem>
          <Problem id="sign-in-both" field="password" aloud={aloud}>
            {problems?.both}
          </Problem>
        </Field>
        <Submit
          state={state}
          box={
            <div ref={humanCheckIn} className={asking ? "mb-4" : undefined} />
          }
        >
          Sign in
        </Submit>
      </form>
    </>
  )
}
