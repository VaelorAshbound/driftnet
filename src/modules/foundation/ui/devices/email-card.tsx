import { useState } from "react"
import { CardContent } from "#/components/ui/card"
import { Field, FieldLabel } from "#/components/ui/field"
import { Input } from "#/components/ui/input"
import { AccountCard, Waiting, WhatCame } from "./account-card"
import { aboutField, CardButton, FormEnd } from "./account-form"
import { EMAIL, emailActions, waitingFor } from "./account-forms"
import type { AccountPage, AccountState } from "./account-page"

/** Where the mails go, and what you sign in with. */
export function EmailCard({
  page,
  state,
}: {
  page: AccountPage
  state: AccountState
}) {
  const [actions] = useState(() => emailActions(page))
  const { account, form } = state
  return (
    <AccountCard
      id={EMAIL.title}
      title="Email"
      hint="You sign in with it, and mails about your account go there."
    >
      {account ? (
        <CardContent className="flex flex-col gap-4">
          <p className="text-body-strong">{account.email}</p>
          {account.emailChange && form !== "email" ? (
            <p>{waitingFor(account.email, account.emailChange)}</p>
          ) : null}
          <WhatCame card="email" state={state} />
          <Ways {...{ state, actions }} />
        </CardContent>
      ) : (
        <Waiting />
      )}
    </AccountCard>
  )
}

function Ways({
  state,
  actions,
}: {
  state: AccountState
  actions: ReturnType<typeof emailActions>
}) {
  const { invalid, error } = aboutField(EMAIL.field, state)
  if (state.form === "email")
    return (
      <form
        method="post"
        noValidate
        onSubmit={actions.onSubmit}
        className="flex flex-col gap-5"
      >
        <Field>
          <FieldLabel htmlFor={EMAIL.field}>New email</FieldLabel>
          <Input
            {...invalid}
            id={EMAIL.field}
            name={EMAIL.field}
            type="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
          />
          {error}
        </Field>
        <FormEnd
          id={EMAIL.send}
          doing="Sending"
          state={state}
          onCancel={actions.close}
        >
          Send link
        </FormEnd>
      </form>
    )
  if (state.account?.emailChange)
    return (
      <div className="flex flex-col gap-3 sm:flex-row">
        <CardButton
          id={EMAIL.again}
          doing="Sending"
          state={state}
          onClick={actions.sendAgain}
        >
          {state.account.emailChange.waitsFor === "old"
            ? "Send again"
            : "Start again"}
        </CardButton>
        <CardButton
          id={EMAIL.cancel}
          doing="Cancelling"
          state={state}
          onClick={actions.cancel}
        >
          Cancel change
        </CardButton>
      </div>
    )
  return (
    <CardButton id={EMAIL.open} state={state} onClick={actions.open}>
      Change email
    </CardButton>
  )
}
