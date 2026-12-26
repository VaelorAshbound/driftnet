import { afterEach, describe, expect, test, vi } from "vite-plus/test"
import { commands, page, userEvent } from "vite-plus/test/browser"
import {
  axeBoth,
  finished,
  inTheme,
  render,
  slot,
  wallpaperReady,
  worstContrast,
} from "#test/browser/harness.ts"
import type { PasskeyRow } from "../../auth/passkey.ts"
import type { Send } from "../auth-call.ts"
import type { Ask, PasskeyAnswer } from "../passkey.ts"
import { PasskeysCard } from "./passkeys-card.tsx"

// DN-18: how the Passkeys card looks, and where the focus goes. What each
// answer does: passkeys-flow.test.ts; with a device: e2e/passkey.spec.ts.
afterEach(async () => {
  vi.restoreAllMocks()
  await commands.emulateMedia({ reducedMotion: "no-preference" })
  await inTheme("light")
})

const row = (id: string, name: string, createdAt: string): PasskeyRow => ({
  id,
  name,
  createdAt,
  credentialId: `credential-${id}`,
})
const PHONE = row("1", "Phone", "2026-03-02T09:00:00.000Z")
const LAPTOP = row("2", "Work laptop", "2026-12-24T14:00:00.000Z")
const NEW = row("3", "Passkey", "2026-12-25T10:00:00.000Z")

const old = () => Response.json({ code: "SESSION_NOT_FRESH" }, { status: 403 })

/** The card, a server with these passkeys, and a device that waits until the
 *  test answers for it. */
function card(passkeys: PasskeyRow[] | null = [PHONE, LAPTOP]) {
  const server = { list: passkeys, change: () => Response.json({}) }
  const send: Send = async (path) => {
    if (!String(path).includes("list-user-passkeys")) return server.change()
    return server.list
      ? Response.json(server.list)
      : new Response("", { status: 500 })
  }
  const prompts: { ask: Ask; answer: (answer: PasskeyAnswer) => void }[] = []
  const start = (ask: Ask) =>
    new Promise<PasskeyAnswer>((answer) => {
      prompts.push({ ask, answer })
      ask.signal.addEventListener("abort", () => answer({ kind: "cancelled" }))
    })
  const el = render(
    <PasskeysCard
      send={send}
      passkeys={{ signIn: start, add: start, forget: async () => {} }}
      memory={{
        passkeyAdded: () => {},
        passkeyGone: () => {},
      }}
    />
  )
  const prompt = async () => {
    await expect.poll(() => prompts.length).toBeGreaterThan(0)
    const newest = prompts.at(-1)
    if (!newest) throw new Error("no prompt")
    return newest
  }
  return { el, server, prompt }
}

const button = (name: string) => page.getByRole("button", { name, exact: true })
const add = () => button("Add a passkey on this device")
const title = () => page.getByRole("heading", { name: "Passkeys" })
const field = () => page.getByRole("textbox", { name: "Passkey name" })

async function listed(passkeys?: PasskeyRow[]) {
  const all = card(passkeys)
  await expect.element(add()).not.toHaveAttribute("aria-disabled", "true")
  return all
}

/** The dialog, once it stands still. */
async function dialog(name: string) {
  const found = page.getByRole("alertdialog", { name })
  await expect.element(found).toBeVisible()
  // Just there, it can stand still because its fade hasn't begun.
  await expect.element(found).toHaveStyle({ opacity: "1" })
  const el = found.element() as HTMLElement
  await finished(el)
  return el
}

function disconnect() {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(false)
  window.dispatchEvent(new Event("offline"))
}

/** Every look, by name. */
const LOOKS: Record<string, () => Promise<HTMLElement>> = {
  "two passkeys": async () => (await listed()).el,
  "no passkeys": async () => (await listed([])).el,
  "a list that didn't come": async () => {
    const { el } = card(null)
    await expect.element(button("Try again")).toBeVisible()
    return el
  },
  "a name to type": async () => {
    const { el } = await listed()
    await button("Rename Phone").click()
    await field().fill("")
    await userEvent.keyboard("{Enter}")
    await expect.element(page.getByText("Give it a name.")).toBeVisible()
    return el
  },
  "an old sign-in": async () => {
    const { el, prompt } = await listed()
    await add().click()
    ;(await prompt()).answer({ kind: "not-fresh" })
    await dialog("Confirm it’s you")
    await button("Cancel").click()
    await expect
      .element(page.getByRole("link", { name: "Sign in again" }))
      .toBeVisible()
    await expect.element(page.getByRole("alertdialog")).not.toBeInTheDocument()
    return el
  },
  "one to remove": async () => {
    await listed()
    await button("Remove Phone").click()
    return dialog("Remove Phone?")
  },
  "the last one to remove": async () => {
    await listed([PHONE])
    await button("Remove Phone").click()
    return dialog("Remove Phone?")
  },
  "waiting for the device": async () => {
    await listed()
    await add().click()
    return dialog("Add a passkey")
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

test("while they load it says so, and nothing can be added", async () => {
  const el = render(<PasskeysCard send={() => new Promise(() => {})} />)
  await expect.element(page.getByText("Loading passkeys")).toBeInTheDocument()
  await expect.element(add()).toHaveAttribute("aria-disabled", "true")
  expect(await axeBoth(el)).toEqual({ light: [], dark: [] })
})

test("without a connection it says what it needs", async () => {
  const { el } = await listed()
  disconnect()
  await expect
    .element(page.getByText("Changes here need a connection."))
    .toBeVisible()
  for (const name of ["Rename Phone", "Remove Phone"])
    await expect.element(button(name)).toHaveAttribute("aria-disabled", "true")
  expect(await axeBoth(el)).toEqual({ light: [], dark: [] })
})

test("the longest name, without a space, is cut off nowhere", async () => {
  await page.viewport(360, 740)
  const cutOff = (el: HTMLElement) => el.scrollWidth > el.clientWidth
  const name = "Larkhaven".repeat(7).slice(0, 60)
  const { el } = await listed([PHONE])
  await button("Rename Phone").click()
  await field().fill(name)
  await userEvent.keyboard("{Enter}")
  await expect.element(page.getByText(`Renamed to ${name}.`)).toBeVisible()
  expect(cutOff(slot(el, "card"))).toBe(false)
  await button(`Remove ${name}`).click()
  expect(cutOff(await dialog(`Remove ${name}?`))).toBe(false)
  await page.viewport(400, 869)
})

// A place that comes with its words is one no screen reader was watching.
test("the place where it says what came of it is always there", async () => {
  const { el } = await listed()
  const places = [...el.querySelectorAll<HTMLElement>("output")]
  expect(places.length).toBeGreaterThan(0)
  for (const place of places) {
    expect(place).toHaveTextContent("")
    expect(getComputedStyle(place).display).not.toBe("none")
  }
})

test("each says when it was added", async () => {
  await listed()
  const rows = page.getByRole("listitem")
  await expect.element(rows.nth(0)).toHaveTextContent("PhoneAdded 2 Mar 2026")
  await expect
    .element(rows.nth(1))
    .toHaveTextContent("Work laptopAdded 24 Dec 2026")
})

test("a list that didn't come can be asked for again", async () => {
  const { server } = card(null)
  await expect
    .element(page.getByRole("alert"))
    .toHaveTextContent("Your passkeys didn’t load.")
  server.list = [PHONE]
  await button("Try again").click()
  await expect.element(button("Rename Phone")).toBeVisible()
})

describe("renaming", () => {
  test("starts in the name, all of it chosen, and Enter saves", async () => {
    await listed()
    await button("Rename Phone").click()
    await expect.element(field()).toHaveFocus()
    // Typed over, not after.
    await userEvent.keyboard("Tablet{Enter}")
    await expect.element(button("Rename Tablet")).toHaveFocus()
    await expect.element(page.getByText("Renamed to Tablet.")).toBeVisible()
  })

  test("Escape keeps the old one", async () => {
    await listed()
    await button("Rename Phone").click()
    await userEvent.keyboard("Tablet{Escape}")
    await expect.element(button("Rename Phone")).toHaveFocus()
  })

  test("an empty one is said in the field", async () => {
    await listed()
    await button("Rename Phone").click()
    await userEvent.keyboard("{Backspace}{Enter}")
    await expect.element(field()).toHaveFocus()
    await expect.element(field()).toHaveAccessibleDescription("Give it a name.")
  })
})

describe("removing", () => {
  test("without a connection it can't, and the dialog says why", async () => {
    await listed()
    await button("Remove Phone").click()
    const el = await dialog("Remove Phone?")
    disconnect()
    const why = page.getByText("Changes here need a connection.")
    await expect.element(why.last()).toBeVisible()
    expect(el.contains(why.last().element())).toBe(true)
    await expect
      .element(button("Remove passkey"))
      .toHaveAttribute("aria-disabled", "true")
    expect(await axeBoth(el)).toEqual({ light: [], dark: [] })
  })

  test("Keep it is first, and leads back to where you were", async () => {
    await listed()
    await button("Remove Phone").click()
    await dialog("Remove Phone?")
    await expect.element(button("Keep it")).toHaveFocus()
    await userEvent.keyboard("{Enter}")
    await expect.element(button("Remove Phone")).toHaveFocus()
  })

  test("then the card's title has the focus: the row is gone", async () => {
    await listed()
    await button("Remove Phone").click()
    await button("Remove passkey").click()
    await expect.element(page.getByText("Phone removed.")).toBeVisible()
    await expect.element(title()).toHaveFocus()
    await expect.element(button("Remove Phone")).not.toBeInTheDocument()
  })

  test("on an old sign-in the dialog turns into Confirm it's you", async () => {
    const { server, prompt } = await listed()
    server.change = old
    await button("Remove Phone").click()
    await button("Remove passkey").click()
    await dialog("Confirm it’s you")
    await expect
      .element(page.getByRole("heading", { name: "Confirm it’s you" }))
      .toHaveFocus()
    server.change = () => Response.json({})
    ;(await prompt()).answer({ kind: "done" })
    await expect.element(page.getByText("Phone removed.")).toBeVisible()
    await expect.element(title()).toHaveFocus()
  })
})

describe("adding", () => {
  test("goes on in the new one's name", async () => {
    const { server, prompt } = await listed()
    await add().click()
    await dialog("Add a passkey")
    const { ask, answer } = await prompt()
    ask.onAnswered(NEW.credentialId)
    await expect
      .element(button("Cancel"))
      .toHaveAttribute("aria-disabled", "true")
    server.list = [PHONE, LAPTOP, NEW]
    answer({ kind: "done" })
    await expect.element(field()).toHaveFocus()
    await expect.element(field()).toHaveValue("Passkey")
  })

  test("Escape stops the device's prompt", async () => {
    const { prompt } = await listed()
    await add().click()
    const { ask } = await prompt()
    await userEvent.keyboard("{Escape}")
    expect(ask.signal.aborted).toBe(true)
    await expect.element(page.getByText("Nothing changed.")).toBeVisible()
    await expect.element(add()).toHaveFocus()
  })
})
