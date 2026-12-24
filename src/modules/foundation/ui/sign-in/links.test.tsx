import { renderToString } from "react-dom/server"
import { expect, test } from "vite-plus/test"
import { ConfirmEmail, Result } from "./confirm-email.tsx"
import { Expired, ResetPassword } from "./reset-password.tsx"

// DN-19: the pages links in our mails lead to, as HTML. In a real browser: links.browser.test.tsx.
const nothing = () => undefined

test("a new password: before the page works, the button is off", () => {
  const html = renderToString(<ResetPassword onSaved={nothing} />)
  expect(html).toContain('autoComplete="new-password"')
  expect(html).toContain("At least 12 characters")
  expect(html).toMatch(/<button type="submit"[^>]* disabled=""/)
  expect(html).toContain("Saving a password needs JavaScript.")
})

test("a reset link that is over leads to a new one", () => {
  expect(renderToString(<Expired />)).toContain('href="/sign-in#forgot"')
})

test("a new email asks before it does anything", () => {
  const html = renderToString(<ConfirmEmail />)
  expect(html).toContain("Change your email?")
  expect(html).toMatch(/<button type="submit"[^>]* disabled=""/)
})

test.each([
  ["sent-to-new", "One more step"],
  ["changed", "Email changed"],
  ["expired", "This link doesn’t work any more"],
] as const)("%s is said", (what, title) => {
  expect(renderToString(<Result what={what} />)).toContain(title)
})
