import { WarningCircleIcon } from "@phosphor-icons/react"
import { useState } from "react"
import { Button } from "#/components/ui/button"
import { CardContent } from "#/components/ui/card"
import { AccountCard, Waiting, WhatCame } from "./account-card"
import {
  CardButton,
  FormEnd,
  PasswordField,
  WhoseAccount,
} from "./account-form"
import { CODES, codesActions, FEW_CODES } from "./account-forms"
import type { AccountPage, AccountState } from "./account-page"
import { KeepCodes } from "./keep-codes"

/** The way in without the phone: how many are left, and new ones. */
export function CodesCard({
  page,
  state,
}: {
  page: AccountPage
  state: AccountState
}) {
  const [actions] = useState(() => codesActions(page))
  const { account, codes, form } = state
  return (
    <AccountCard
      id={CODES.title}
      title="Two-factor"
      hint="A backup code takes the place of the authenticator app’s, once."
    >
      {account ? (
        <CardContent className="flex flex-col gap-4">
          {codes ? null : <Left count={account.backupCodesLeft} />}
          <WhatCame card="codes" state={state} />
          <KeepCodes {...{ page, state }} />
          {codes ? <NewCodes {...{ codes, actions }} /> : null}
          {!codes && form === "codes" ? (
            <form
              method="post"
              noValidate
              onSubmit={actions.onSubmit}
              className="flex flex-col gap-5"
            >
              <WhoseAccount state={state} />
              <p>The codes you have now stop working.</p>
              <PasswordField
                id={CODES.password}
                label="Your password"
                kind="current"
                state={state}
              />
              <FormEnd
                id={CODES.make}
                doing="Making codes"
                state={state}
                onCancel={actions.close}
              >
                Make new codes
              </FormEnd>
            </form>
          ) : null}
          {!codes && form !== "codes" ? (
            <CardButton id={CODES.open} state={state} onClick={actions.open}>
              Make new codes
            </CardButton>
          ) : null}
        </CardContent>
      ) : (
        <Waiting />
      )}
    </AccountCard>
  )
}

const Left = ({ count }: { count: number }) => (
  <>
    <p>{count} of 10 backup codes left.</p>
    {count < FEW_CODES ? (
      <p className="flex gap-2.5 rounded-lg bg-secondary px-3.5 py-3 text-meta">
        <WarningCircleIcon aria-hidden="true" className="size-5 shrink-0" />
        Without a code and your phone you can’t get in. Make new ones soon.
      </p>
    ) : null}
  </>
)

function NewCodes({
  codes,
  actions,
}: {
  codes: string[]
  actions: ReturnType<typeof codesActions>
}) {
  return (
    <>
      <p id="codes-hint">
        Your new backup codes. Keep them where you can reach them without this
        phone: they are shown only now.
      </p>
      {/* A font of equal widths: there an l is no I, and a 0 no O. */}
      <ul
        id={CODES.list}
        tabIndex={-1}
        aria-label="New backup codes"
        aria-describedby="codes-hint"
        className="grid list-[''] grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2 rounded-lg bg-secondary p-3.5 [font-family:ui-monospace,monospace] text-body outline-none select-all"
      >
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <div className="flex flex-col gap-3 sm:flex-row">
        <Button type="button" variant="secondary" onClick={actions.copy}>
          Copy
        </Button>
        <Button type="button" variant="secondary" onClick={actions.download}>
          Download
        </Button>
        <Button type="button" onClick={actions.saved}>
          I have saved them
        </Button>
      </div>
    </>
  )
}
