import { afterEach, describe, expect, test, vi } from "vite-plus/test"
import { page, userEvent } from "vite-plus/test/browser"
import {
  axeBoth,
  inTheme,
  render,
  slot,
  wallpaperReady,
  worstContrast,
} from "#test/browser/harness.ts"
import type { WidgetOptions } from "./human-check.ts"
import { SignIn } from "./sign-in.tsx"

// DN-17: how the sign-in screen looks, and where the focus goes. What each
// answer does: flow.test.ts; with the real server: e2e/sign-in.spec.ts.
const EMAIL = "owner@example.com"
const PASSWORD = "correct horse battery"
const ANSWERS = {
  code: () => Response.json({ twoFactorRedirect: true }),
  in: () => Response.json({ user: {} }),
  wrong: () => Response.json({ code: "INVALID_CODE" }, { status: 401 }),
  limited: () =>
    new Response("", { status: 429, headers: { "retry-after": "600" } }),
}

afterEach(async () => {
  vi.restoreAllMocks()
  await inTheme("light")
})

function screen({ human = true } = {}) {
  const server = vi.spyOn(window, "fetch")
  const onDone = vi.fn<() => void>()
  const widgets: WidgetOptions[] = []
  const el = render(
    <SignIn
      onDone={onDone}
      load={async () => ({
        render(_box, options) {
          widgets.push(options)
          if (human) options.callback("token")
          return "widget"
        },
        reset: () => widgets.at(-1)?.callback("token"),
        remove: () => {},
      })}
    />
  )
  const answer = (what: keyof typeof ANSWERS) =>
    server.mockResolvedValueOnce(ANSWERS[what]())
  return { el, card: slot(el, "card"), answer, server, onDone, widgets }
}

const box = (name: string) => page.getByRole("textbox", { name, exact: true })
const password = () => page.getByLabelText("Password", { exact: true })
const button = (name: string) => page.getByRole("button", { name, exact: true })
const heading = (name: string) => page.getByRole("heading", { name })

async function sendPassword() {
  await box("Email").fill(EMAIL)
  await password().fill(PASSWORD)
  await userEvent.keyboard("{Enter}")
}

async function atCode() {
  const all = screen()
  all.answer("code")
  await sendPassword()
  await expect.element(heading("Enter the 6-digit code")).toBeVisible()
  return all
}

/** Every look the card has, by name. */
const LOOKS = {
  "the password": async () => screen(),
  "both fields empty": async () => {
    const all = screen()
    await button("Sign in").click()
    await expect.element(page.getByText("Enter your email.")).toBeVisible()
    return all
  },
  "a wrong password": async () => {
    const all = screen()
    all.answer("wrong")
    await sendPassword()
    await expect.element(page.getByText(/password is wrong/)).toBeVisible()
    return all
  },
  "the code": atCode,
  "a wrong backup code": async () => {
    const all = await atCode()
    await button("Use a backup code instead").click()
    all.answer("wrong")
    await box("Backup code").fill("abcde-12345")
    await userEvent.keyboard("{Enter}")
    await expect.element(page.getByText(/works only once/)).toBeVisible()
    return all
  },
}

describe.each(Object.entries(LOOKS))("%s", (_name, look) => {
  test("passes axe in both themes", async () => {
    const { card } = await look()
    // The page as a whole, with its landmarks: e2e/a11y.spec.ts.
    expect(await axeBoth(card)).toEqual({ light: [], dark: [] })
  })

  test.each(["light", "dark"] as const)(
    "is easy to read in %s",
    async (theme) => {
      const { card } = await look()
      await inTheme(theme)
      await wallpaperReady()
      expect(await worstContrast(card)).toBeGreaterThanOrEqual(4.5)
    }
  )
})

test("from the email to the app with the keyboard alone", async () => {
  const { answer, onDone } = screen()
  // Opening the page takes no focus: a phone's keyboard would cover half.
  expect(document.activeElement).toBe(document.body)
  answer("code")
  await sendPassword()
  await expect.element(box("Code")).toHaveFocus()
  answer("wrong")
  await userEvent.keyboard("111111{Enter}")
  await expect
    .element(box("Code"))
    .toHaveAccessibleDescription(/That code didn’t work/)
  await expect.element(box("Code")).toHaveFocus()
  // What was wrong is selected: the next code takes its place.
  answer("in")
  await userEvent.keyboard("204816{Enter}")
  await vi.waitFor(() => expect(onDone).toHaveBeenCalledOnce())
  await expect.element(box("Code")).toHaveValue("204816")
})

test("a wrong password is said at both fields, and selected", async () => {
  await LOOKS["a wrong password"]()
  for (const field of [box("Email"), password()]) {
    await expect.element(field).toHaveAttribute("aria-invalid", "true")
    await expect
      .element(field)
      .toHaveAccessibleDescription("Email or password is wrong.")
  }
  await expect.element(password()).toHaveFocus()
  await userEvent.keyboard("x")
  await expect.element(password()).toHaveValue("x")
})

test("back from the code: the email is still there, the password isn't", async () => {
  await atCode()
  await button("Back").click()
  await expect.element(box("Email")).toHaveValue(EMAIL)
  await expect.element(password()).toHaveValue("")
  await expect.element(password()).toHaveFocus()
})

test("the password can be looked at, and is hidden while it is sent", async () => {
  const { server } = screen()
  await password().fill(PASSWORD)
  await button("Show password").click()
  await expect.element(password()).toHaveAttribute("type", "text")
  await expect
    .element(button("Show password"))
    .toHaveAttribute("aria-pressed", "true")
  server.mockReturnValueOnce(new Promise(() => {}))
  await box("Email").fill(EMAIL)
  await userEvent.keyboard("{Enter}")
  await expect
    .element(button("Signing in Sign in"))
    .toHaveAttribute("aria-disabled", "true")
  await expect.element(password()).toHaveAttribute("type", "password")
})

test("what is in the way is said once it comes, and the button waits", async () => {
  const { el, answer, server } = screen()
  const said = el.querySelector("output")
  expect(said?.textContent).toBe("")
  answer("limited")
  await sendPassword()
  await expect.poll(() => said?.textContent).toMatch(/Try again in 10 minutes/)
  await expect
    .element(button("Sign in"))
    .toHaveAttribute("aria-disabled", "true")
  await expect
    .element(button("Sign in"))
    .toHaveAccessibleDescription(/Try again in 10 minutes/)
  await userEvent.keyboard("{Enter}")
  expect(server).toHaveBeenCalledOnce()
})

test("Turnstile's own box has room between the note and the button", async () => {
  const { el, widgets } = screen({ human: false })
  await vi.waitFor(() => expect(widgets).toHaveLength(1))
  widgets[0]?.["before-interactive-callback"]()
  await expect
    .poll(() => el.querySelector("output")?.textContent)
    .toBe("One quick check that you’re a person.")
  const place = el.querySelector("output + div")
  expect(place && getComputedStyle(place).marginBottom).toBe("16px")
})

test("nothing above an error moves when it comes", async () => {
  const { answer } = screen()
  const top = () => heading("Sign in").element().getBoundingClientRect().top
  const before = top()
  answer("wrong")
  await sendPassword()
  await expect.element(page.getByText(/password is wrong/)).toBeVisible()
  expect(top()).toBe(before)
})
