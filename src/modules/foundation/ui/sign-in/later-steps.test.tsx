import { renderToString } from "react-dom/server"
import { expect, test } from "vite-plus/test"
import { formOf } from "../form.ts"
import { signInFlow } from "./flow.ts"
import { LaterStep } from "./later-steps.tsx"

// DN-19: the forgotten password's steps, as HTML. In a real browser:
// sign-in.browser.test.tsx.
const nothing = () => undefined

const later = (step: "code" | "forgot" | "sent" | "password", email = "") => {
  const flow = signInFlow({ onDone: nothing })
  const { onSubmit, humanCheckIn, go } = flow
  const state = { ...flow.state(), step, email }
  return renderToString(
    <LaterStep {...{ state, onSubmit, humanCheckIn, go }} />
  )
}

test("a forgotten password asks for the email, and has the one you typed", () => {
  const html = later("forgot", "owner@example.com")
  expect(html).toContain("Forgot your password?")
  expect(html).toMatch(/<input[^>]*value="owner@example.com"/)
  expect(html).toContain("Send the link")
})

test("the link is on its way, whoever's email it was", () => {
  expect(later("sent")).toContain("If that’s your email")
  expect(later("code")).toContain("Enter the 6-digit code")
  expect(later("password")).toBe("")
})

test("what is typed so far, and nothing for a button outside a form", () => {
  expect([...formOf(new EventTarget()).keys()]).toEqual([])
})
