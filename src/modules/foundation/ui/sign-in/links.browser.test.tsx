import { hydrateRoot } from "react-dom/client"
import { renderToString } from "react-dom/server"
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vite-plus/test"
import { page, userEvent } from "vite-plus/test/browser"
import {
  axeBoth,
  frames,
  inTheme,
  mount,
  render,
  slot,
  wallpaperReady,
  worstContrast,
} from "#test/browser/harness.ts"
import { ConfirmEmail } from "./confirm-email.tsx"
import { ResetPassword } from "./reset-password.tsx"

// DN-19: the two pages that links in our mails lead to. With the real
// server: e2e/account.spec.ts.
const TOKEN = "a".repeat(64)
const server = vi.spyOn(window, "fetch")
const onSaved = vi.fn<() => void>()
const here = window.location.href
const at = (token: string) => window.history.replaceState(null, "", `#${token}`)

beforeEach(() => {
  server.mockReset()
  onSaved.mockReset()
})
afterEach(async () => {
  window.history.replaceState(null, "", here)
  await inTheme("light")
})

function reset(token = TOKEN) {
  at(token)
  return slot(render(<ResetPassword onSaved={onSaved} />), "card")
}
function confirm(token = TOKEN) {
  at(token)
  return slot(render(<ConfirmEmail />), "card")
}

const field = () => page.getByLabelText("New password", { exact: true })
const button = (name: string) => page.getByRole("button", { name, exact: true })
const heading = (name: string) => page.getByRole("heading", { name })
const no = (code: string, status = 400) => Response.json({ code }, { status })
const result = (what: string) => Response.json({ json: { result: what } })

async function send(typed: string) {
  await field().fill(typed)
  await userEvent.keyboard("{Enter}")
}

const LOOKS = {
  "a new password": async () => reset(),
  "one that is too short": async () => {
    const card = reset()
    await send("too short")
    await expect
      .element(page.getByText("Use at least 12 characters."))
      .toBeVisible()
    return card
  },
  "a reset link that is over": async () => {
    const card = reset("")
    await expect
      .element(heading("This link doesn’t work any more"))
      .toHaveFocus()
    return card
  },
  "another email": async () => confirm(),
  "on to the new address": async () => {
    const card = confirm()
    server.mockResolvedValueOnce(result("sent-to-new"))
    await button("Yes, change it").click()
    await expect.element(heading("One more step")).toHaveFocus()
    return card
  },
}

describe.each(Object.entries(LOOKS))("%s", (_name, look) => {
  test("passes axe in both themes", async () => {
    expect(await axeBoth(await look())).toEqual({ light: [], dark: [] })
  })

  test.each(["light", "dark"] as const)(
    "is easy to read in %s",
    async (theme) => {
      const card = await look()
      await inTheme(theme)
      await wallpaperReady()
      expect(await worstContrast(card)).toBeGreaterThanOrEqual(4.5)
    }
  )
})

describe("a new password", () => {
  test("goes with the link's token, and the page waits to be left", async () => {
    reset()
    server.mockResolvedValueOnce(Response.json({ status: true }))
    await send("a better horse battery")
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalledOnce())
    const [url, init] = server.mock.calls[0] ?? []
    expect(url).toBe("/api/auth/reset-password")
    expect(JSON.parse(init?.body as string)).toEqual({
      token: TOKEN,
      newPassword: "a better horse battery",
    })
    await expect
      .element(page.getByRole("button", { name: /Save password/ }))
      .toHaveAttribute("aria-disabled", "true")
  })

  test("too short: said at the field, each time, and nothing is sent", async () => {
    reset()
    await send("too short")
    await expect.element(field()).toHaveFocus()
    await expect
      .element(field())
      .toHaveAccessibleDescription("Use at least 12 characters.")
    const first = page.getByRole("alert").element()
    await userEvent.keyboard("{Enter}")
    await expect
      .poll(() => page.getByRole("alert").query() === first)
      .toBe(false)
    expect(server).not.toHaveBeenCalled()
  })

  test("saved with the button: the problem is said once, at the field", async () => {
    reset()
    await field().fill("too short")
    await button("Save password").click()
    await expect.element(field()).toHaveFocus()
    await expect
      .element(field())
      .toHaveAccessibleDescription("Use at least 12 characters.")
    expect(page.getByRole("alert").query()).toBeNull()
  })

  test("a link that was used says so, and the way to a new one", async () => {
    reset()
    server.mockResolvedValueOnce(no("INVALID_TOKEN"))
    await send("a better horse battery")
    await expect
      .element(heading("This link doesn’t work any more"))
      .toHaveFocus()
    await expect
      .element(page.getByRole("link", { name: "Send a new link" }))
      .toHaveAttribute("href", "/sign-in#forgot")
    // The answer to the try before may have been lost on its way.
    await expect
      .element(heading("This link doesn’t work any more"))
      .toHaveAccessibleDescription(
        /If you just saved a new password, it counts/
      )
    await expect
      .element(page.getByRole("link", { name: "Sign in" }))
      .toHaveAttribute("href", "/sign-in")
    expect(onSaved).not.toHaveBeenCalled()
  })

  test("a try that failed can be made again", async () => {
    reset()
    server.mockRejectedValueOnce(new TypeError("Failed to fetch"))
    await send("a better horse battery")
    await expect.element(page.getByText(/didn’t go through/)).toBeVisible()
    server.mockResolvedValueOnce(Response.json({ status: true }))
    await button("Save password").click()
    await vi.waitFor(() => expect(onSaved).toHaveBeenCalledOnce())
  })

  test("what you typed before the page woke up stays", async () => {
    at(TOKEN)
    const main = mount(renderToString(<ResetPassword onSaved={onSaved} />))
    await field().fill("a better horse battery")
    const root = hydrateRoot(
      main.parentElement as Element,
      <ResetPassword onSaved={onSaved} />
    )
    await frames(4)
    await expect.element(field()).toHaveValue("a better horse battery")
    root.unmount()
  })

  test("another link in the same tab starts over", async () => {
    reset("")
    window.location.hash = TOKEN
    await expect.element(field()).toBeVisible()
  })
})

describe("another email", () => {
  test("nothing happens until you say yes", async () => {
    confirm()
    await expect.element(heading("Change your email?")).toBeVisible()
    expect(server).not.toHaveBeenCalled()
  })

  test.each([
    ["changed", "Email changed"],
    ["expired", "This link doesn’t work any more"],
  ])("%s", async (what, title) => {
    confirm()
    server.mockResolvedValueOnce(result(what))
    await button("Yes, change it").click()
    await expect.element(heading(title)).toHaveFocus()
  })

  test("half a link is told before anything is asked", async () => {
    confirm("abc")
    await expect
      .element(heading("This link doesn’t work any more"))
      .toHaveFocus()
    expect(server).not.toHaveBeenCalled()
  })

  test("too many tries: how long to wait, and the button is off", async () => {
    confirm()
    const data = { retryAfterSeconds: 90 }
    server.mockResolvedValueOnce(
      Response.json(
        {
          json: {
            defined: true,
            code: "RATE_LIMITED",
            status: 429,
            message: "Too many tries.",
            data,
          },
        },
        { status: 429 }
      )
    )
    await button("Yes, change it").click()
    await expect.element(page.getByText(/in 2 minutes/)).toBeVisible()
    await expect
      .element(button("Yes, change it"))
      .toHaveAttribute("aria-disabled", "true")
  })

  test("no connection: said, and off until it is back", async () => {
    const online = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false)
    confirm()
    await expect
      .element(page.getByText("Confirming needs a connection."))
      .toBeVisible()
    online.mockReturnValue(true)
    window.dispatchEvent(new Event("online"))
    await expect
      .element(page.getByText("Confirming needs a connection."))
      .not.toBeInTheDocument()
    online.mockRestore()
  })
})
