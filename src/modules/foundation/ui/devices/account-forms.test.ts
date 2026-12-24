import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vite-plus/test"
import { useAccountPage } from "#test/support/account-page.ts"
import {
  email,
  mailWorks,
  openBrowser,
  outbox,
  password,
} from "#test/support/sign-in.ts"
import {
  CODES,
  codesActions,
  EMAIL,
  emailActions,
  leaveAfterAll,
  PASSWORD,
  passwordActions,
  waitingFor,
} from "./account-forms.ts"

// DN-19: the cards Password, Two-factor and Email, with our real server.
const { owner, open, signedIn, age } = useAccountPage()
const NEW = "a better horse battery"
const NEW_EMAIL = "new-owner@example.com"

beforeEach(() => {
  outbox.length = 0
  mailWorks.now = true
})
afterEach(() => vi.restoreAllMocks())

const form = (fields: Record<string, string>) => {
  const data = new FormData()
  for (const [name, value] of Object.entries(fields)) data.set(name, value)
  return data
}
/** Nothing comes back. */
const lose = () =>
  vi.stubGlobal("fetch", async () => new Response("", { status: 500 }))

describe("the password", () => {
  const typed = (current: string, next = NEW, others = true) =>
    form({
      [PASSWORD.current]: current,
      [PASSWORD.new]: next,
      ...(others && { [PASSWORD.others]: "on" }),
    })

  test("a new one, and the other devices are signed out", async () => {
    const { page, logs } = await open({ others: 1 })
    const card = passwordActions(page)
    card.open()
    expect(page.state()).toMatchObject({
      form: "password",
      focus: { field: PASSWORD.current },
    })
    const saving = card.save(typed(password))
    expect(page.state().busy).toBe(PASSWORD.save)
    await saving
    expect(page.state()).toMatchObject({
      busy: null,
      form: null,
      devices: [{ isCurrent: true }],
      said: { text: "Password changed. Your other devices are signed out." },
      focus: { field: PASSWORD.title },
    })
    expect(await signedIn()).toBe(1)
    logs.expectLogged("foundation.password.changed")
    const anywhere = openBrowser(owner.db)
    expect((await anywhere.typePassword(password)).status).toBe(401)
    expect((await anywhere.typePassword(NEW)).status).toBe(200)
  })

  test("without the tick the others stay", async () => {
    const { page } = await open({ others: 1 })
    await passwordActions(page).save(typed(password, NEW, false))
    expect(page.state().said?.text).toBe("Password changed.")
    expect(page.state().devices).toHaveLength(2)
    expect(await signedIn()).toBe(2)
  })

  test("what is missing is said at each field, the focus at the first", async () => {
    const { page } = await open()
    const card = passwordActions(page)
    card.open()
    await card.save(typed("", "short"))
    expect(page.state()).toMatchObject({
      busy: null,
      problems: {
        texts: {
          [PASSWORD.current]: "Enter your current password.",
          [PASSWORD.new]: "Use at least 12 characters.",
        },
        aloud: undefined,
      },
      focus: { field: PASSWORD.current },
    })
  })

  test("a wrong one now is said at its field, each time anew", async () => {
    const { page, focusOn } = await open()
    const card = passwordActions(page)
    card.open()
    await card.save(typed("not the password"))
    expect(page.state()).toMatchObject({
      form: "password",
      said: null,
      problems: {
        texts: { [PASSWORD.current]: "That’s not your current password." },
        nth: 1,
        aloud: undefined,
      },
    })
    focusOn(PASSWORD.current)
    await card.save(typed("nor this one"))
    expect(page.state().problems).toMatchObject({
      nth: 1,
      aloud: PASSWORD.current,
    })
  })

  test("no answer: it may count already", async () => {
    const { page } = await open()
    const card = passwordActions(page)
    card.open()
    lose()
    await card.save(typed(password))
    expect(page.state()).toMatchObject({ form: "password", problems: null })
    expect(page.state().said?.text).toMatch(/the new one counts already/)
  })

  test("Cancel closes it, and the focus is back at its button", async () => {
    const { page, connect } = await open()
    const card = passwordActions(page)
    card.open()
    connect(false)
    card.close()
    expect(page.state()).toMatchObject({
      form: null,
      focus: { field: PASSWORD.open },
    })
    card.open()
    expect(page.state().form).toBeNull()
  })
})

describe("the backup codes", () => {
  const typed = (value: string) => form({ [CODES.password]: value })

  test("new ones are shown until you have them, and work", async () => {
    const { page, logs } = await open()
    const card = codesActions(page)
    card.open()
    await card.make(typed(password))
    const { codes } = page.state()
    expect(codes).toHaveLength(10)
    expect(page.state()).toMatchObject({
      form: null,
      account: { backupCodesLeft: 10 },
      focus: { field: CODES.list },
    })
    logs.expectLogged("foundation.backup-codes.renewed")
    // Coming back to the page doesn't take them away.
    await page.load()
    expect(page.state().codes).toBe(codes)
    card.saved()
    expect(page.state()).toMatchObject({
      codes: null,
      focus: { field: CODES.title },
    })
    const anywhere = openBrowser(owner.db)
    await anywhere.typePassword()
    const [code] = codes ?? []
    const path = "/two-factor/verify-backup-code"
    const answer = await anywhere.post(path, { code })
    expect(answer.status).toBe(200)
  })

  test("signed in a while ago: it's you first, with the passkey", async () => {
    const { page } = await open({ passkey: true })
    await age(16)
    const card = codesActions(page)
    card.open()
    await card.make(typed(password))
    expect(page.state().codes).toHaveLength(10)
  })

  test("a wrong password, and none", async () => {
    const { page } = await open()
    const card = codesActions(page)
    await card.make(typed(""))
    expect(page.state().problems?.texts).toEqual({
      [CODES.password]: "Enter your password.",
    })
    await card.make(typed("not the password"))
    expect(page.state()).toMatchObject({
      codes: null,
      problems: { texts: { [CODES.password]: "That’s not your password." } },
    })
  })

  test("no answer: the old ones may be gone", async () => {
    const { page } = await open()
    lose()
    await codesActions(page).make(typed(password))
    expect(page.state().said?.text).toMatch(/may have stopped working/)
  })

  test("too many tries: said, with how long", async () => {
    const { page } = await open()
    vi.stubGlobal(
      "fetch",
      async () =>
        new Response("", { status: 429, headers: { "retry-after": "60" } })
    )
    await codesActions(page).make(typed(password))
    await passwordActions(page).save(
      form({ [PASSWORD.current]: password, [PASSWORD.new]: NEW })
    )
    expect(page.state().said).toEqual({
      card: "password",
      text: "Too many tries. Try again in 1 minute.",
    })
  })

  test("Cancel closes the form, and no code changed", async () => {
    const { page } = await open()
    const card = codesActions(page)
    card.open()
    card.close()
    expect(page.state()).toMatchObject({
      form: null,
      codes: null,
      focus: { field: CODES.open },
      account: { backupCodesLeft: 10 },
    })
  })

  test("leaving is asked about only while they can be lost", async () => {
    const { page } = await open()
    const proceed = vi.fn<() => void>()
    page.set({ busy: CODES.make })
    leaveAfterAll(page.state(), proceed)
    page.set({ busy: null, codes: ["one"] })
    leaveAfterAll(page.state(), proceed)
    expect(proceed).not.toHaveBeenCalled()
    page.set({ codes: null })
    leaveAfterAll(page.state(), undefined)
    leaveAfterAll(page.state(), proceed)
    expect(proceed).toHaveBeenCalledOnce()
  })

  test("a slow copy says nothing once they are gone", async () => {
    const { page } = await open()
    const card = codesActions(page)
    let copied = () => {}
    const writeText = () => new Promise<void>((resolve) => (copied = resolve))
    vi.stubGlobal("navigator", { clipboard: { writeText } })
    page.set({ codes: ["one"] })
    const copying = card.copy()
    card.saved()
    copied()
    await copying
    expect(page.state().said?.text).toBe("Your old codes don’t work any more.")
  })

  test("are copied and saved as they are", async () => {
    const { page } = await open()
    const card = codesActions(page)
    const writeText = vi.fn<(text: string) => Promise<void>>()
    vi.stubGlobal("navigator", { clipboard: { writeText } })
    await card.copy()
    card.download()
    expect(writeText).not.toHaveBeenCalled()
    page.set({ codes: ["one", "two"] })
    await card.copy()
    const text = "Driftnet backup codes. Each works once.\n\none\ntwo\n"
    expect(writeText).toHaveBeenCalledExactlyOnceWith(text)
    expect(page.state().said?.text).toMatch(/^Copied/)
    writeText.mockRejectedValue(new Error("not allowed"))
    await card.copy()
    expect(page.state().said?.text).toMatch(/^Copying didn’t work/)
    const click = vi.fn<() => void>()
    vi.stubGlobal("document", { createElement: () => ({ click }) })
    card.download()
    expect(click).toHaveBeenCalledOnce()
  })
})

describe("the email", () => {
  const typed = (value: string) => form({ [EMAIL.field]: value })

  test("a change waits for the link, can be sent again and taken back", async () => {
    const { page } = await open()
    const card = emailActions(page)
    card.open()
    await card.send(typed(` ${NEW_EMAIL.toUpperCase()} `))
    const waiting = { newEmail: NEW_EMAIL, waitsFor: "old" }
    expect(page.state()).toMatchObject({
      form: null,
      account: { email, emailChange: waiting },
      said: { text: "Link sent." },
      focus: { field: EMAIL.title },
    })
    expect(outbox.map(({ to }) => to)).toEqual([email])
    await page.load()
    expect(page.state().account?.emailChange).toEqual(waiting)
    await card.sendAgain()
    expect(outbox).toHaveLength(2)
    await card.cancel()
    expect(page.state().account?.emailChange).toBeNull()
    expect(page.state().said?.text).toMatch(/^Cancelled/)
    await card.sendAgain()
    expect(outbox).toHaveLength(2)
    await card.cancel()
    expect(page.state().said?.text).toMatch(/nothing left to cancel/)
  })

  test("what can't be one is said at the field", async () => {
    const { page } = await open()
    const card = emailActions(page)
    card.open()
    const said: unknown[] = []
    // The last one passes the page's check, not the server's.
    for (const value of ["", "nobody", email, "a..b@example.com"]) {
      await card.send(typed(value))
      said.push(page.state().problems?.texts[EMAIL.field])
    }
    expect(said).toEqual([
      "Enter your email.",
      "That doesn’t look like an email address.",
      "That’s your email already.",
      "That doesn’t look like an email address.",
    ])
    expect(outbox).toHaveLength(0)
  })

  test("a mail that didn't go out leaves no change waiting", async () => {
    const { page } = await open()
    const card = emailActions(page)
    await card.send(typed(NEW_EMAIL))
    mailWorks.now = false
    await card.sendAgain()
    expect(page.state()).toMatchObject({
      account: { emailChange: null },
      said: { text: "That didn’t go through. Try again." },
      // The button it was asked with is gone.
      focus: { field: EMAIL.title },
    })
  })

  test("Cancel closes the form", async () => {
    const { page } = await open()
    const card = emailActions(page)
    card.open()
    card.close()
    expect(page.state()).toMatchObject({
      form: null,
      focus: { field: EMAIL.open },
    })
  })

  test("the words say which inbox has the link", () => {
    const change = (waitsFor: "old" | "new") =>
      waitingFor("old@example.com", { newEmail: "new@example.com", waitsFor })
    expect(change("old")).toContain("we sent to old@example.com")
    expect(change("new")).toContain("we sent to new@example.com")
  })
})
