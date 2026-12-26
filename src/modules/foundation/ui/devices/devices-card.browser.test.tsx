import { RouterContextProvider } from "@tanstack/react-router"
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vite-plus/test"
import { commands, page as screen, userEvent } from "vite-plus/test/browser"
import {
  axeBoth,
  finished,
  inTheme,
  render,
  wallpaperReady,
  worstContrast,
} from "#test/browser/harness.ts"
import { anyRouter } from "#test/support/any-router.ts"
import type { Id } from "#/lib/ids.ts"
import type { Account, SignedInDevice } from "../../contract.ts"
import type { Ask, PasskeyAnswer } from "../passkey.ts"
import type { callApi } from "../rpc-call.ts"
import AccountCards from "./account-cards.tsx"

// DN-19: how the cards of Sign-in and devices look, and where the focus goes.
// What each answer does: account-page.test.ts.
afterEach(async () => {
  vi.restoreAllMocks()
  await commands.emulateMedia({ reducedMotion: "no-preference" })
  await inTheme("light")
})

const device = (id: string, name: string, days: number): SignedInDevice => ({
  sessionId: id as Id<"Session">,
  device: name,
  lastSeenAt: new Date(Date.now() - days * 24 * 60 * 60_000),
  isCurrent: id === "1",
})
const HERE = device("1", "Chrome on Android", 0)
const LAPTOP = device("2", "Firefox on Linux", 1)
const OLD = device("3", "Safari on a Mac with a name that goes on", 6)
const ACCOUNT: Account = {
  email: "owner@example.com",
  backupCodesLeft: 7,
  emailChange: null,
}

type Asked = Parameters<typeof callApi>[0]

// All five cards at once, for the contrast of what is drawn.
beforeEach(() => screen.viewport(412, 1900))

/** The cards, a server with these devices, and a device of the owner's that
 *  waits until the test answers for it. */
function cards(
  devices: SignedInDevice[] | null,
  { fresh = true, account = {} as Partial<Account> } = {}
) {
  const server = { fresh, revoked: true }
  const no = { kind: "failed" } as const
  const ours = {
    account: {
      get: async () => (devices ? { ...ACCOUNT, ...account } : no),
      changeEmail: async () => ({ sent: true }),
      cancelEmailChange: async () => ({ cancelled: true }),
    },
    session: {
      list: async () => devices ?? no,
      revoke: async () => ({ revoked: server.revoked }),
      revokeOthers: async () =>
        server.fresh ? { revoked: 2 } : ({ kind: "not-fresh" } as const),
    },
  }
  const api = async (ask: Asked) => {
    const value = await ask(ours as never)
    const refused =
      value !== null && typeof value === "object" && "kind" in value
    return refused ? value : { kind: "done", value }
  }
  const prompts: ((answer: PasskeyAnswer) => void)[] = []
  const signIn = (ask: Ask) =>
    new Promise<PasskeyAnswer>((answer) => {
      prompts.push((given) => {
        if (given.kind === "done") {
          server.fresh = true
          ask.onAnswered("a passkey")
        }
        answer(given)
      })
      ask.signal.addEventListener("abort", () => answer({ kind: "cancelled" }))
    })
  const router = anyRouter()
  const first = render(
    <RouterContextProvider router={router}>
      <AccountCards
        api={api as typeof callApi}
        passkeys={{ signIn }}
        memory={{ hasPasskey: () => true, passkeyGone: () => {} }}
      >
        <p>Passkeys</p>
      </AccountCards>
    </RouterContextProvider>
  )
  // All cards, not only the first thing on the page.
  return { el: first.parentElement as HTMLElement, server, prompts, router }
}

const button = (name: string | RegExp) =>
  screen.getByRole("button", { name, exact: true })
const others = () => button("Sign out all other devices")
const title = () => screen.getByRole("heading", { name: "Signed-in devices" })

async function dialog() {
  const found = screen.getByRole("alertdialog", { name: "Confirm it’s you" })
  await expect.element(found).toBeVisible()
  // Just there, it can stand still because its fade hasn't begun.
  await expect.element(found).toHaveStyle({ opacity: "1" })
  const el = found.element() as HTMLElement
  await finished(el)
  return el
}

const field = (name: string) =>
  screen.getByRole("textbox", { name, exact: true })
/** Hidden, so it has no role. */
const secret = (name: string) => screen.getByLabelText(name, { exact: true })

/** New codes on the page, not saved yet. */
async function withNewCodes() {
  const shown = cards([HERE])
  const server = answer({ backupCodes: ["aB3dE-fG7h1", "aB3dE-fG7h2"] })
  await button("Make new codes").click()
  await secret("Your password").fill("correct horse battery")
  await button("Make new codes").click()
  await expect
    .element(screen.getByRole("list", { name: "New backup codes" }))
    .toBeVisible()
  // The measuring asks for a picture.
  server.mockRestore()
  return shown
}
const leaving = () =>
  screen.getByRole("alertdialog", { name: "Leave without your new codes?" })

const LOOKS: Record<string, () => Promise<HTMLElement>> = {
  "three devices": async () => {
    const { el } = cards([HERE, LAPTOP, OLD])
    await expect.element(others()).toBeVisible()
    return el
  },
  "only this one": async () => {
    const { el } = cards([HERE])
    await expect
      .element(screen.getByText("Only this device is signed in."))
      .toBeVisible()
    return el
  },
  "a list that didn't come": async () => {
    const { el } = cards(null)
    await expect.element(button("Try again")).toBeVisible()
    return el
  },
  "a new password, and what is wrong with it": async () => {
    const { el } = cards([HERE])
    await button("Change password").click()
    await button("Save password").click()
    await expect
      .element(screen.getByText("Enter your current password."))
      .toBeVisible()
    return el
  },
  "new codes, and few left": async () => {
    const { el } = cards([HERE], { account: { backupCodesLeft: 3 } })
    await button("Make new codes").click()
    await expect.element(secret("Your password")).toBeVisible()
    return el
  },
  "an email that waits for its link": async () => {
    const { el } = cards([HERE], {
      account: {
        emailChange: { newEmail: "new-owner@example.com", waitsFor: "old" },
      },
    })
    await expect.element(button("Cancel change")).toBeVisible()
    return el
  },
  "leaving before new codes are saved": async () => {
    // Clear of the words behind it: axe can't tell those from its own.
    await screen.viewport(412, 3200)
    const { router } = await withNewCodes()
    void router.navigate({ to: "/more" })
    // It fades in.
    await expect.element(leaving()).toHaveStyle({ opacity: "1" })
    const el = leaving().element() as HTMLElement
    await finished(el)
    return el
  },
  "Confirm it's you": async () => {
    cards([HERE, LAPTOP, OLD], { fresh: false })
    await others().click()
    return dialog()
  },
}

describe.each(Object.entries(LOOKS))("%s", (_name, look) => {
  test("passes axe in both themes", async () => {
    expect(await axeBoth(await look())).toEqual({ light: [], dark: [] })
  })

  test.each(["light", "dark"] as const)(
    "is easy to read in %s",
    async (theme) => {
      // The fingerprint fades in and out while it waits.
      await commands.emulateMedia({ reducedMotion: "reduce" })
      const el = await look()
      await inTheme(theme)
      await wallpaperReady()
      expect(await worstContrast(el)).toBeGreaterThanOrEqual(4.5)
    }
  )
})

test("each button says whose it is", async () => {
  cards([HERE, LAPTOP])
  await expect.element(button("Sign out this device")).toBeVisible()
  await expect
    .element(button("Sign out Firefox on Linux, active yesterday"))
    .toBeVisible()
  // For one alone its own button does.
  await expect.element(others()).not.toBeInTheDocument()
})

test("one signed out leaves the list, and the focus its button", async () => {
  cards([HERE, LAPTOP])
  await button(/Firefox on Linux/).click()
  await expect
    .element(screen.getByText("Firefox on Linux is signed out."))
    .toBeVisible()
  await expect.element(title()).toHaveFocus()
  expect(screen.getByRole("listitem").all()).toHaveLength(1)
})

test("one that was signed out already says so in its row", async () => {
  const { server } = cards([HERE, LAPTOP])
  server.revoked = false
  await button(/Firefox on Linux/).click()
  await expect.element(screen.getByText("Was already signed out")).toBeVisible()
  await expect.element(button(/Firefox on Linux/)).not.toBeInTheDocument()
  await expect.element(title()).toHaveFocus()
})

test("confirmed: done, and the focus is with the news", async () => {
  const { prompts } = cards([HERE, LAPTOP, OLD], { fresh: false })
  await others().click()
  await dialog()
  prompts[0]?.({ kind: "done" })
  await expect
    .element(screen.getByText("All other devices are signed out."))
    .toBeVisible()
  await expect.element(screen.getByRole("alertdialog")).not.toBeInTheDocument()
  await expect.element(title()).toHaveFocus()
})

test("Cancel: nothing changed, and the focus is back", async () => {
  cards([HERE, LAPTOP, OLD], { fresh: false })
  await others().click()
  await dialog()
  await button("Cancel").click()
  await expect.element(screen.getByText(/^Nothing changed\./)).toBeVisible()
  await expect.element(others()).toHaveFocus()
  await expect
    .element(screen.getByRole("link", { name: "Sign in again" }))
    .toHaveAttribute("href", "/sign-in?next=%2Fmore%2Fdevices")
})

test("no connection: each button says why it is off", async () => {
  cards([HERE, LAPTOP, OLD])
  await expect.element(others()).toBeVisible()
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false)
  window.dispatchEvent(new Event("offline"))
  for (const name of [/^Sign out all other/, /^Sign out this device/])
    await expect
      .element(screen.getByRole("button", { name }))
      .toHaveAccessibleDescription("Changes here need a connection.")
})

test("no connection: said, and nothing can start", async () => {
  cards([HERE, LAPTOP, OLD])
  await expect.element(others()).toBeVisible()
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false)
  window.dispatchEvent(new Event("offline"))
  await expect
    .element(screen.getByText("Changes here need a connection."))
    .toBeVisible()
  await expect.element(others()).toHaveAttribute("aria-disabled", "true")
})

/** Our server's answers to the calls that aren't our own procedures. */
const answer = (body: object, status = 200) =>
  vi
    .spyOn(window, "fetch")
    .mockImplementation(async () => Response.json(body, { status }))

test("a wrong password now is said at its field, and out loud", async () => {
  cards([HERE])
  answer({ code: "INVALID_PASSWORD" }, 400)
  await button("Change password").click()
  await expect.element(secret("Current password")).toHaveFocus()
  await secret("Current password").fill("not the password")
  await secret("New password").fill("a better horse battery")
  await secret("Current password").click()
  await userEvent.keyboard("{Enter}")
  await expect
    .element(screen.getByRole("alert"))
    .toHaveTextContent("That’s not your current password.")
  await expect
    .element(secret("Current password"))
    .toHaveAccessibleDescription("That’s not your current password.")
  await expect.element(secret("Current password")).toHaveFocus()
})

test("Cancel gives the focus back to the button that opened it", async () => {
  cards([HERE])
  await button("Change email").click()
  await expect.element(field("New email")).toHaveFocus()
  await button("Cancel").click()
  await expect.element(button("Change email")).toHaveFocus()
})

test("new codes have the focus, and are shown once", async () => {
  const { el } = cards([HERE])
  const backupCodes = Array.from({ length: 10 }, (_, i) => `aB3dE-fG7h${i}`)
  answer({ backupCodes })
  await button("Make new codes").click()
  await secret("Your password").fill("correct horse battery")
  await button("Make new codes").click()
  const list = screen.getByRole("list", { name: "New backup codes" })
  await expect.element(list).toHaveFocus()
  expect(list.getByRole("listitem").all()).toHaveLength(10)
  // The measuring below asks for a picture.
  vi.restoreAllMocks()
  expect(await axeBoth(el)).toEqual({ light: [], dark: [] })
  await wallpaperReady()
  expect(await worstContrast(el)).toBeGreaterThanOrEqual(4.5)
  await button("I have saved them").click()
  await expect.element(list).not.toBeInTheDocument()
  await expect
    .element(screen.getByRole("heading", { name: "Two-factor" }))
    .toHaveFocus()
})

test("leaving before the new codes are saved asks first", async () => {
  const { router } = await withNewCodes()
  const list = screen.getByRole("list", { name: "New backup codes" })
  const path = () => router.history.location.pathname

  void router.navigate({ to: "/more" })
  const asks = leaving()
  await expect.element(asks).toBeVisible()
  await button("Stay").click()
  await expect.element(asks).not.toBeInTheDocument()
  await expect.element(list).toHaveFocus()
  expect(path()).toBe("/")

  void router.navigate({ to: "/more" })
  await button("Leave").click()
  await vi.waitFor(() => expect(path()).toBe("/more"))
})

test("nothing to lose after all: it leaves by itself", async () => {
  const { router } = cards([HERE])
  const held: ((said: Response) => void)[] = []
  vi.spyOn(window, "fetch").mockImplementation(
    () => new Promise((resolve) => held.push(resolve))
  )
  await button("Make new codes").click()
  await secret("Your password").fill("not the password")
  await button("Make new codes").click()
  await vi.waitFor(() => expect(held).toHaveLength(1))
  void router.navigate({ to: "/more" })
  await expect.element(leaving()).toBeVisible()
  held[0]?.(Response.json({ code: "INVALID_PASSWORD" }, { status: 400 }))
  await expect.element(leaving()).not.toBeInTheDocument()
  await vi.waitFor(() => expect(router.history.location.pathname).toBe("/more"))
})

test("on a narrow phone nothing is cut off", async () => {
  await screen.viewport(320, 1900)
  const newEmail = `${"larkhaven".repeat(6)}@example.com`
  const { el } = cards([HERE, OLD], {
    account: { emailChange: { newEmail, waitsFor: "new" } },
  })
  await button("Change password").click()
  await expect.element(secret("New password")).toBeVisible()
  const wide = [...el.querySelectorAll<HTMLElement>("[data-slot=card]")].filter(
    (card) => card.scrollWidth > card.clientWidth
  )
  expect(wide).toEqual([])
})
