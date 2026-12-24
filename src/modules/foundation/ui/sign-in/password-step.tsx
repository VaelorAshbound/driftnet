import { EyeIcon, EyeSlashIcon } from "@phosphor-icons/react"
import { useState } from "react"
import { Button } from "#/components/ui/button"
import { Field, FieldError, FieldLabel } from "#/components/ui/field"
import { Input } from "#/components/ui/input"
import type { SignInFlow, SignInState } from "./flow"
import { Submit, Title } from "./parts"

export function PasswordStep({
  state,
  onSubmit,
  humanCheckIn,
}: { state: SignInState } & Pick<SignInFlow, "onSubmit" | "humanCheckIn">) {
  const { email, busy, problems, asking } = state
  const [wanted, setWanted] = useState(false)
  // Hidden again while it is on its way.
  const shown = wanted && !busy
  const both = problems?.both ? "sign-in-both" : undefined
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
            aria-invalid={Boolean(problems?.email ?? both)}
            aria-describedby={problems?.email ? "email-error" : both}
          />
          <FieldError id="email-error" role={undefined}>
            {problems?.email}
          </FieldError>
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
              aria-invalid={Boolean(problems?.password ?? both)}
              aria-describedby={problems?.password ? "password-error" : both}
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
          <FieldError id="password-error" role={undefined}>
            {problems?.password}
          </FieldError>
          <FieldError id="sign-in-both" role={undefined}>
            {problems?.both}
          </FieldError>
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
