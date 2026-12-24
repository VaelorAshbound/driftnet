import { renderToString } from "react-dom/server"
import { describe, expect, test } from "vite-plus/test"
import { CodeStep } from "./code-step.tsx"
import { signInFlow } from "./flow.ts"
import { PasswordStep } from "./password-step.tsx"
import { SignIn } from "./sign-in.tsx"

// DN-17: the sign-in screen in the server's HTML, before any script runs.
const nothing = () => undefined
const field = (html: string, id: string) =>
  new RegExp(`<input[^>]*id="${id}"[^>]*>`).exec(html)?.[0] ?? ""

describe("the first screen on the server", () => {
  const html = renderToString(<SignIn onDone={nothing} />)

  test("is a real form that a password manager knows", () => {
    expect(html).toMatch(/<form[^>]* method="post"/)
    expect(field(html, "email")).toContain('type="email"')
    expect(field(html, "email")).toContain('name="email"')
    expect(field(html, "email")).toContain('autoComplete="username"')
    expect(field(html, "password")).toContain('type="password"')
    expect(field(html, "password")).toContain('autoComplete="current-password"')
  })

  test("can't be sent before the page works: the browser would do it", () => {
    expect(html).toMatch(/<button type="submit"[^>]* disabled=""/)
    expect(html).not.toContain('aria-disabled="true"')
  })

  test("has no style attribute, and shows no error", () => {
    expect(html).not.toMatch(/\sstyle=/)
    expect(html).not.toContain('aria-invalid="true"')
    expect(html).not.toContain('role="alert"')
  })
})

test("someone who was signed out is told so from the start", () => {
  const words = "You were signed out on this device."
  expect(renderToString(<SignIn onDone={nothing} />)).not.toContain(words)
  expect(
    renderToString(<SignIn onDone={nothing} trouble="signed-out" />)
  ).toContain(words)
})

test("without JavaScript it says what it needs", () => {
  const html = renderToString(<SignIn onDone={nothing} />)
  expect(/<noscript>(.*?)<\/noscript>/.exec(html)?.[1]).toContain(
    "Signing in needs JavaScript."
  )
})

test.each([
  ["code", 'inputMode="numeric"', "Trust this device for 30 days", true],
  ["backup", 'autoCapitalize="none"', "Each works once", false],
] as const)("the %s step", (step, attribute, words, trust) => {
  const flow = signInFlow({ onDone: nothing })
  flow.go(step)
  const html = renderToString(
    <CodeStep
      step={step}
      state={flow.state()}
      onSubmit={flow.onSubmit}
      go={flow.go}
    />
  )
  expect(field(html, "code")).toContain(attribute)
  expect(field(html, "code")).toContain('autoComplete="one-time-code"')
  expect(html).toContain(words)
  // Never ticked for you.
  expect(field(html, "trust") !== "").toBe(trust)
  expect(html).not.toContain("checked")
  expect(html).not.toMatch(/\sstyle=/)
})

test.each([
  [{ offline: true }, "Signing in needs a connection."],
  [{ minutes: 2 }, "Too many tries. Try again in 2 minutes."],
  [{ asking: true }, "One quick check that you’re a person."],
  [{ trouble: "expired" }, "That took too long. Sign in again."],
] as const)("%j is said above the button, which points to it", (now, words) => {
  const flow = signInFlow({ onDone: nothing })
  const html = renderToString(
    <PasswordStep
      state={{ ...flow.state(), ...now }}
      onSubmit={flow.onSubmit}
      humanCheckIn={flow.humanCheckIn}
      askPasskey={flow.askPasskey}
      onForgot={flow.onForgot}
    />
  )
  expect(html).toMatch(
    new RegExp(`<output[^>]*><span id="sign-in-note".*${words}</span></output>`)
  )
  expect(html).toMatch(/type="submit"[^>]* aria-describedby="sign-in-note"/)
})
