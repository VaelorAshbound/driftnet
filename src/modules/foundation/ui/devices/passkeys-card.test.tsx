import { renderToString } from "react-dom/server"
import { describe, expect, test } from "vite-plus/test"
import { FingerSpot } from "../finger-spot.tsx"
import { DeviceStep, OfferStep } from "../sign-in/passkey-steps.tsx"
import { signInFlow } from "../sign-in/flow.ts"
import { PasskeysCard, Rows } from "./passkeys-card.tsx"
import PasskeysDialog, { wordsFor } from "./passkeys-dialog.tsx"
import { NAME, passkeysFlow, type PasskeysState } from "./passkeys-flow.ts"

// DN-18: what each state of the passkeys draws, without a browser. How it
// looks and where the focus goes: the browser tests.
const flow = passkeysFlow()
const row = (id: string, name: string) => ({
  id,
  name,
  credentialId: `credential-${id}`,
  createdAt: "2026-12-24T14:00:00.000Z",
})
const PHONE = row("1", "Phone")
const LAPTOP = row("2", "Work laptop")
const now = (next: Partial<PasskeysState> = {}): PasskeysState => ({
  ...flow.state(),
  passkeys: [PHONE, LAPTOP],
  ...next,
})
const rows = (state: PasskeysState, off = false) =>
  renderToString(
    <Rows passkeys={state.passkeys ?? []} {...{ off, state, flow }} />
  )

test("on the server the card says that it loads", () => {
  const html = renderToString(<PasskeysCard />)
  expect(html).toContain("Loading passkeys")
  expect(html).toMatch(/aria-disabled="true"[^>]*>.*Add a passkey on this/)
  expect(html).not.toMatch(/\sstyle=/)
})

describe("the rows", () => {
  test("have a name, a date, and buttons that say whose they are", () => {
    const html = rows(now())
    expect(html).toContain("Added 24 Dec 2026")
    expect(html).toContain('aria-label="Rename Phone"')
    expect(html).toContain('aria-label="Remove Work laptop"')
    expect(html).not.toContain('aria-disabled="true"')
    expect(rows(now(), true).match(/aria-disabled="true"/g)).toHaveLength(4)
  })

  test("none at all is said in words", () => {
    expect(rows(now({ passkeys: [] }))).toContain(
      "You sign in with your password and a code."
    )
  })

  test("one is a form while its name is open", () => {
    const html = rows(now({ renaming: "1" }))
    expect(html).toMatch(new RegExp(`<input[^>]*id="${NAME}"`))
    expect(html).toContain('value="Phone"')
    expect(html).toContain('aria-label="Rename Work laptop"')
    expect(html).not.toContain("passkey-name-error")
    const wrong = now({ renaming: "1", nameProblem: "Give it a name." })
    expect(rows(wrong)).toContain('aria-describedby="passkey-name-error"')
  })
})

describe("the dialog", () => {
  test.each([
    [{ dialog: "add" }, "Add a passkey", "Cancel"],
    [{ dialog: "confirm" }, "Confirm it’s you", "Cancel"],
    [{ dialog: "remove", target: PHONE }, "Remove Phone?", "Keep it"],
    [{ dialog: "remove" }, "Remove this passkey?", "Keep it"],
  ] as const)("%j", (next, title, no) => {
    expect(wordsFor(now(next))).toMatchObject({ title, no })
  })

  test("the last passkey says what you lose", () => {
    const remove = { dialog: "remove", target: PHONE } as const
    const last = "This is your last passkey."
    expect(wordsFor(now(remove)).text).not.toContain(last)
    expect(wordsFor(now({ ...remove, passkeys: [PHONE] })).text).toContain(last)
  })

  test("is nothing at all while it is closed", () => {
    expect(renderToString(<PasskeysDialog state={now()} flow={flow} />)).toBe(
      ""
    )
  })
})

describe("on the sign-in page", () => {
  const signIn = signInFlow({ onDone: () => undefined })

  test.each([
    ["device", false, "Use your fingerprint or screen lock"],
    ["device", true, "Signing in…"],
    ["adding", false, "to save a passkey for Driftnet"],
    ["adding", true, "Saving your passkey…"],
  ] as const)("%s, answered: %s", (step, busy, words) => {
    const html = renderToString(
      <DeviceStep step={step} busy={busy} cancel={signIn.cancel} />
    )
    expect(html).toContain(words)
    expect(html.includes('aria-disabled="true"')).toBe(busy)
  })

  test("the finger's spot is a drawing, said nowhere", () => {
    expect(renderToString(<FingerSpot />)).toMatch(/^<div aria-hidden="true"/)
  })

  test("the offer can't be taken without a connection, but refused", () => {
    const html = renderToString(
      <OfferStep
        state={{ ...signIn.state(), offline: true }}
        addPasskey={signIn.addPasskey}
        notNow={signIn.notNow}
      />
    )
    expect(html.match(/aria-disabled="true"/g)).toHaveLength(1)
    expect(html).toMatch(/aria-disabled="true"[^>]*>.*Add a passkey<.*Not now/)
  })
})
