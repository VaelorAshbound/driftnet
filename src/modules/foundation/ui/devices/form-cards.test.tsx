import { RouterContextProvider } from "@tanstack/react-router"
import { renderToString } from "react-dom/server"
import { expect, test } from "vite-plus/test"
import { anyRouter } from "#test/support/any-router.ts"
import type { Account } from "../../contract.ts"
import { accountPage, type AccountState } from "./account-page.ts"
import { CodesCard } from "./codes-card.tsx"
import { EmailCard } from "./email-card.tsx"
import { PasswordCard } from "./password-card.tsx"

// DN-19: what each state of the cards with a form draws, without a browser.
const page = accountPage()

const account: Account = {
  email: "owner@example.com",
  backupCodesLeft: 7,
  emailChange: null,
}
const draw = (
  Card: typeof PasswordCard,
  next: Partial<AccountState>
): string => {
  const state = { ...page.state(), account, ...next }
  return renderToString(
    <RouterContextProvider router={anyRouter()}>
      <Card {...{ page, state }} />
    </RouterContextProvider>
  ).replaceAll("<!-- -->", "")
}

test("the password waits for whose it is", () => {
  expect(draw(PasswordCard, { account: null })).not.toContain("<button")
})

test("the password's form says whose it is, and what is wrong", () => {
  expect(draw(PasswordCard, {})).toContain("Change password")
  const texts = { "new-password": "Enter a new password." }
  const html = draw(PasswordCard, {
    form: "password",
    busy: "save-password",
    problems: { texts, nth: 1, aloud: "new-password" },
  })
  expect(html).toMatch(/autoComplete="username"[^>]*value="owner@example.com"/)
  expect(html).toMatch(/role="alert"[^>]*>Enter a new password\./)
  expect(html).not.toContain("At least 12 characters.")
  expect(html).toContain('aria-label="Saving"')
})

test("the codes: how many, a warning when few, and new ones once", () => {
  expect(draw(CodesCard, { account: null })).not.toContain("left.")
  expect(draw(CodesCard, {})).toContain("7 of 10 backup codes left.")
  expect(draw(CodesCard, {})).not.toContain("Make new ones soon.")
  const few = { ...account, backupCodesLeft: 3 }
  expect(draw(CodesCard, { account: few })).toContain("Make new ones soon.")
  expect(draw(CodesCard, { form: "codes" })).toContain("Your password")
  const html = draw(CodesCard, { codes: ["one-1", "two-2"] })
  expect(html).toContain("<li>two-2</li>")
  expect(html).not.toContain("codes left")
})

test("the email: the one of now, a form, or a change that waits", () => {
  expect(draw(EmailCard, { account: null })).not.toContain("Change email")
  expect(draw(EmailCard, {})).toContain("Change email")
  expect(draw(EmailCard, { form: "email" })).toContain("Send link")
  const waiting = (waitsFor: "old" | "new") =>
    draw(EmailCard, {
      account: {
        ...account,
        emailChange: { newEmail: "n@example.com", waitsFor },
      },
      busy: "cancel-email-change",
    })
  expect(waiting("old")).toContain("Send again")
  expect(waiting("new")).toContain("Start again")
  expect(waiting("new")).toContain('aria-label="Cancelling"')
})
