import { useState } from "react"
import { CardContent } from "#/components/ui/card"
import { AccountCard, Waiting, WhatCame } from "./account-card"
import {
  CardButton,
  FormEnd,
  PasswordField,
  WhoseAccount,
} from "./account-form"
import { PASSWORD, passwordActions } from "./account-forms"
import type { AccountPage, AccountState } from "./account-page"

/** A new password, for who knows the one of now. */
export function PasswordCard({
  page,
  state,
}: {
  page: AccountPage
  state: AccountState
}) {
  const [actions] = useState(() => passwordActions(page))
  return (
    <AccountCard
      id={PASSWORD.title}
      title="Password"
      hint="You sign in with it and a code when there’s no passkey."
    >
      {state.account ? (
        <CardContent className="flex flex-col gap-4">
          <WhatCame card="password" state={state} />
          {state.form === "password" ? (
            <form
              method="post"
              noValidate
              onSubmit={actions.onSubmit}
              className="flex flex-col gap-5"
            >
              <WhoseAccount state={state} />
              <PasswordField
                id={PASSWORD.current}
                label="Current password"
                kind="current"
                state={state}
              />
              <PasswordField
                id={PASSWORD.new}
                label="New password"
                kind="new"
                hint="At least 12 characters."
                state={state}
              />
              <div className="flex items-center gap-3">
                <input
                  type="checkbox"
                  id={PASSWORD.others}
                  name={PASSWORD.others}
                  defaultChecked
                  className="size-6 accent-brand"
                />
                <label htmlFor={PASSWORD.others} className="text-label">
                  Sign out my other devices
                </label>
              </div>
              <FormEnd
                id={PASSWORD.save}
                doing="Saving"
                state={state}
                onCancel={actions.close}
              >
                Save password
              </FormEnd>
            </form>
          ) : (
            <CardButton id={PASSWORD.open} state={state} onClick={actions.open}>
              Change password
            </CardButton>
          )}
        </CardContent>
      ) : (
        <Waiting />
      )}
    </AccountCard>
  )
}
