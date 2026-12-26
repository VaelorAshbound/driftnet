import { afterEach, describe, expect, test, vi } from "vite-plus/test"
import { commands, page, userEvent } from "vite-plus/test/browser"
import {
  axeBoth,
  inTheme,
  render,
  slot,
  wallpaperReady,
  worstContrast,
} from "#test/browser/harness.ts"
import { deviceMemory, type LastSignIn } from "../device-memory.ts"
import type { devicePasskeys } from "../device-passkeys.ts"
import type { Ask, PasskeyAnswer } from "../passkey.ts"
import { SignIn } from "./sign-in.tsx"

// DN-18: how the passkey's steps look, and where the focus goes. What each
// answer does: passkey-flow.test.ts; with a device: e2e/passkey.spec.ts.
type Passkeys = typeof devicePasskeys

afterEach(async () => {
  vi.restoreAllMocks()
  await commands.emulateMedia({ reducedMotion: "no-preference" })
  await inTheme("light")
})

/** The screen, and a device that waits until the test answers for it. */
function screen({ last = null as LastSignIn | null } = {}) {
  const prompts: { ask: Ask; answer: (answer: PasskeyAnswer) => void }[] = []
  const start = (ask: Ask) =>
    new Promise<PasskeyAnswer>((answer) => {
      prompts.push({ ask, answer })
      ask.signal.addEventListener("abort", () => answer({ kind: "cancelled" }))
    })
  const signIn = vi.fn<Passkeys["signIn"]>(start)
  const onDone = vi.fn<() => void>()
  const el = render(
    <SignIn
      onDone={onDone}
      load={async () => ({
        render(_box, options) {
          options.callback("token")
          return "widget"
        },
        reset: () => {},
        remove: () => {},
      })}
      passkeys={{
        signIn,
        add: start,
        canAutofill: async () => true,
        checksFingers: async () => true,
      }}
      memory={{
        ...deviceMemory,
        last: () => last,
        signedIn: () => {},
        mayOffer: () => true,
        passkeyAdded: () => {},
        passkeyGone: () => {},
        offerDeclined: () => {},
      }}
    />
  )
  const prompt = async () => {
    await expect.poll(() => prompts.length).toBeGreaterThan(0)
    const newest = prompts.at(-1)
    if (!newest) throw new Error("no prompt")
    return newest
  }
  return { el, card: slot(el, "card"), prompt, signIn, onDone }
}

const button = (name: string) => page.getByRole("button", { name, exact: true })
const heading = (name: string) => page.getByRole("heading", { name })
const passkey = () => button("Sign in with your passkey")
const email = () => page.getByRole("textbox", { name: "Email", exact: true })

async function atPrompt() {
  const all = screen()
  await passkey().click()
  await expect.element(heading("Check your device")).toBeVisible()
  return all
}

async function atOffer() {
  const all = screen()
  const server = vi.spyOn(window, "fetch")
  server.mockResolvedValueOnce(Response.json({ twoFactorRedirect: true }))
  await email().fill("owner@example.com")
  await page.getByLabelText("Password", { exact: true }).fill("a password")
  await userEvent.keyboard("{Enter}")
  const code = page.getByRole("textbox", { name: "Code", exact: true })
  await expect.element(code).toHaveFocus()
  server.mockResolvedValueOnce(Response.json({ user: {} }))
  await userEvent.keyboard("204816{Enter}")
  await expect.element(heading("Use your fingerprint next time?")).toBeVisible()
  return all
}

/** Every look the passkey gives the card, by name. */
const LOOKS = {
  "used here before": async () => {
    const all = screen({ last: "passkey" })
    await expect.element(page.getByText(/^Last signed in/)).toBeVisible()
    return all
  },
  "waiting for the device": atPrompt,
  cancelled: async () => {
    const all = await atPrompt()
    await button("Cancel").click()
    await expect.element(page.getByText(/^Nothing changed/)).toBeVisible()
    return all
  },
  "a passkey Driftnet doesn't have": async () => {
    const all = await atPrompt()
    ;(await all.prompt()).answer({ kind: "unknown-passkey" })
    await expect.element(page.getByText(/this passkey any more/)).toBeVisible()
    return all
  },
  "the offer": atOffer,
  "nothing added": async () => {
    const all = await atOffer()
    await button("Add a passkey").click()
    await button("Cancel").click()
    await expect.element(page.getByText(/^Nothing was added/)).toBeVisible()
    return all
  },
}

describe.each(Object.entries(LOOKS))("%s", (_name, look) => {
  test("passes axe in both themes", async () => {
    const { card } = await look()
    expect(await axeBoth(card)).toEqual({ light: [], dark: [] })
  })

  test.each(["light", "dark"] as const)(
    "is easy to read in %s",
    async (theme) => {
      // The fingerprint fades in and out while it waits.
      await commands.emulateMedia({ reducedMotion: "reduce" })
      const { card } = await look()
      await inTheme(theme)
      await wallpaperReady()
      expect(await worstContrast(card)).toBeGreaterThanOrEqual(4.5)
    }
  )
})

test("the passkey is the first thing the keyboard meets", async () => {
  const { signIn } = screen()
  await userEvent.keyboard("{Tab}")
  await expect.element(passkey()).toHaveFocus()
  await expect
    .element(passkey())
    .toHaveAccessibleDescription("With your fingerprint, face or screen lock.")
  // Nobody signed in here before: the list stays the browser's own.
  await expect.element(email()).toHaveAttribute("autocomplete", "username")
  expect(signIn).not.toHaveBeenCalled()
})

test("waiting is read from its title on, and Cancel leads back", async () => {
  const { prompt } = await atPrompt()
  await expect.element(heading("Check your device")).toHaveFocus()
  await expect
    .element(heading("Check your device"))
    .toHaveAccessibleDescription(/^Use your fingerprint or screen lock/)
  const { ask } = await prompt()
  await userEvent.keyboard("{Tab}")
  await expect.element(button("Cancel")).toHaveFocus()
  await userEvent.keyboard("{Enter}")
  expect(ask.signal.aborted).toBe(true)
  await expect.element(passkey()).toHaveFocus()
  await expect
    .element(passkey())
    .toHaveAccessibleDescription(
      "Nothing changed. Try again, or use your password."
    )
})

test("Escape is Cancel", async () => {
  await atPrompt()
  await userEvent.keyboard("{Escape}")
  await expect.element(passkey()).toHaveFocus()
})

test("once the device has answered there is nothing to cancel", async () => {
  const { card, prompt, onDone } = await atPrompt()
  const { ask, answer } = await prompt()
  ask.onAnswered("a passkey")
  await expect.element(page.getByText("Signing in…")).toBeVisible()
  expect(await axeBoth(card)).toEqual({ light: [], dark: [] })
  await expect
    .element(button("Cancel"))
    .toHaveAttribute("aria-disabled", "true")
  answer({ kind: "done" })
  await vi.waitFor(() => expect(onDone).toHaveBeenCalledOnce())
})

test("without a passkey the email field says why you are there", async () => {
  const { prompt } = await atPrompt()
  ;(await prompt()).answer({ kind: "no-passkeys" })
  await expect.element(email()).toHaveFocus()
  await expect
    .element(email())
    .toHaveAccessibleDescription(
      "This browser can’t use passkeys. Use your password."
    )
})

test("the email field's list has the passkey where it was used", async () => {
  const { prompt, onDone } = screen({ last: "passkey" })
  await expect
    .element(email())
    .toHaveAttribute("autocomplete", "username webauthn")
  await expect
    .element(passkey())
    .toHaveAccessibleDescription("Last signed in with your passkey.")
  // Nothing opens, and nothing takes the focus.
  expect(document.activeElement).toBe(document.body)
  const { ask, answer } = await prompt()
  ask.onAnswered("a passkey")
  await expect
    .element(button("Signing in Sign in"))
    .toHaveAttribute("aria-disabled", "true")
  answer({ kind: "done" })
  await vi.waitFor(() => expect(onDone).toHaveBeenCalledOnce())
})

test("the offer is read from its title on, and Not now goes in", async () => {
  const { onDone } = await atOffer()
  const title = heading("Use your fingerprint next time?")
  await expect.element(title).toHaveFocus()
  await expect
    .element(title)
    .toHaveAccessibleDescription(/^Add a passkey on this device/)
  expect(onDone).not.toHaveBeenCalled()
  await button("Not now").click()
  expect(onDone).toHaveBeenCalledOnce()
})

test("after a no from the device, the offer says so", async () => {
  await LOOKS["nothing added"]()
  await expect
    .element(heading("Use your fingerprint next time?"))
    .toHaveAccessibleDescription(
      "Nothing was added. Try again, or choose Not now."
    )
})
