import { expect as soon, type Browser, type Page } from "@playwright/test"
import { open } from "./screens"
import { SIGNED_OUT } from "./support/owner"
import { test } from "./support/own-app"

// DN-19: a forgotten password and a new email, from the mail to the end, with
// the real server and a Resend of our own. One after the other: there is one
// owner. The rules themselves: test/account.test.ts, test/change-email.test.ts.
test.describe.configure({ mode: "serial" })
test.use({ signsOthersOut: true })

// Turnstile's own script takes a while the first time (sign-in.spec.ts).
const expect = soon.configure({ timeout: 20_000 })

const NEW_PASSWORD = "a better horse battery"
const LAST_PASSWORD = "the best horse battery yet"
const NEW_EMAIL = "new-owner@example.com"

/** A page in a browser of its own, and what that complains about. */
async function openPage(
  browser: Browser,
  origin: string,
  storageState: string | (typeof SIGNED_OUT)["storageState"]
) {
  const context = await browser.newContext({ baseURL: origin, storageState })
  const page = await context.newPage()
  const complaints: string[] = []
  page.on("pageerror", (error) => complaints.push(error.message))
  page.on("console", (message) => {
    if (/Content Security Policy/.test(message.text()))
      complaints.push(message.text())
  })
  return { page, complaints }
}

const call = (page: Page, origin: string, name: string, json: object = {}) =>
  page.request.post(`/api/rpc/foundation/${name}`, {
    data: { json },
    headers: { origin, "sec-fetch-site": "same-origin" },
  })

async function signIn(page: Page, email: string, password: string) {
  await page.getByRole("textbox", { name: "Email", exact: true }).fill(email)
  await page.getByLabel("Password", { exact: true }).fill(password)
  await page.getByRole("button", { name: "Sign in", exact: true }).click()
}

test("a forgotten password: mail, new one, signed out everywhere, in", async ({
  browser,
  app,
}) => {
  test.setTimeout(90_000)
  const { origin, owner, signedIn } = app
  const other = await openPage(browser, origin, signedIn)
  expect((await call(other.page, origin, "session/current")).status()).toBe(200)

  const { page, complaints } = await openPage(
    browser,
    origin,
    SIGNED_OUT.storageState
  )
  await page.goto("/sign-in")
  await page.getByRole("button", { name: "Forgot your password?" }).click()
  const email = page.getByRole("textbox", { name: "Email", exact: true })
  await expect(email).toBeFocused()
  await email.fill(owner.email)
  await page.keyboard.press("Enter")
  await expect(
    page.getByRole("heading", { name: "Check your inbox" })
  ).toBeFocused()

  const link = await app.linkIn("Set a new password for Driftnet", owner.email)
  await open(page, link)
  await page.getByLabel("New password", { exact: true }).fill(NEW_PASSWORD)
  await page.keyboard.press("Enter")
  await page.waitForURL("/sign-in?why=password-saved")
  await expect(page.getByText("Password saved. Sign in with it.")).toBeVisible()
  expect((await call(other.page, origin, "session/current")).status()).toBe(401)

  await signIn(page, owner.email, owner.password)
  await expect(page.getByText("Email or password is wrong.")).toBeVisible()
  await signIn(page, owner.email, NEW_PASSWORD)
  await page
    .getByRole("textbox", { name: "Code", exact: true })
    .fill(await app.rightCode())
  await page.getByRole("button", { name: "Verify" }).click()
  await page.waitForURL("/")
  await page.context().storageState({ path: signedIn })

  // The link is used up.
  await open(page, link)
  await page.getByLabel("New password", { exact: true }).fill(NEW_PASSWORD)
  await page.keyboard.press("Enter")
  await expect(
    page.getByRole("heading", { name: "This link doesn’t work any more" })
  ).toBeFocused()
  await page.getByRole("link", { name: "Send a new link" }).click()
  await expect(
    page.getByRole("heading", { name: "Forgot your password?" })
  ).toBeVisible()
  expect(complaints).toEqual([])
})

test("a new email: a yes from the old address, then from the new", async ({
  browser,
  app,
}) => {
  test.setTimeout(90_000)
  const { origin, owner, signedIn } = app
  const inside = await openPage(browser, origin, signedIn)
  const asked = await call(inside.page, origin, "account/changeEmail", {
    newEmail: NEW_EMAIL,
  })
  expect(asked.status()).toBe(200)

  // Both mails are read where nobody is signed in.
  const { page, complaints } = await openPage(
    browser,
    origin,
    SIGNED_OUT.storageState
  )
  const yes = page.getByRole("button", { name: "Yes, change it" })
  await open(
    page,
    await app.linkIn("Change your email for Driftnet?", owner.email)
  )
  await yes.click()
  await expect(
    page.getByRole("heading", { name: "One more step" })
  ).toBeFocused()

  await open(
    page,
    await app.linkIn("Confirm your new email for Driftnet", NEW_EMAIL)
  )
  await yes.click()
  await expect(
    page.getByRole("heading", { name: "Email changed" })
  ).toBeFocused()
  const account = await call(inside.page, origin, "account/get")
  expect(await account.json()).toMatchObject({ json: { email: NEW_EMAIL } })
  expect(complaints).toEqual([])
})

test("signing the other device out, from Sign-in and devices", async ({
  browser,
  app,
}) => {
  test.setTimeout(90_000)
  const { origin, signedIn } = app
  const other = await openPage(browser, origin, signedIn)
  await open(other.page, "/")

  const { page, complaints } = await openPage(
    browser,
    origin,
    SIGNED_OUT.storageState
  )
  await page.goto("/sign-in?next=%2Fmore%2Fdevices")
  await signIn(page, NEW_EMAIL, NEW_PASSWORD)
  await page
    .getByRole("textbox", { name: "Code", exact: true })
    .fill(await app.rightCode())
  await page.getByRole("button", { name: "Verify" }).click()
  await page.waitForURL("/more/devices")

  const devices = page.getByRole("region", { name: "Signed-in devices" })
  await expect(devices.getByRole("listitem")).toHaveCount(2)
  await devices.getByRole("button", { name: /^Sign out .* on / }).click()
  await expect(devices.getByText(/ is signed out\.$/)).toBeVisible()
  await expect(
    devices.getByRole("heading", { name: "Signed-in devices" })
  ).toBeFocused()
  await expect(devices.getByRole("listitem")).toHaveCount(1)

  // New backup codes, with the password again; the browser may save them.
  await page.getByRole("button", { name: "Make new codes" }).click()
  await page.getByLabel("Your password", { exact: true }).fill(NEW_PASSWORD)
  await page.getByRole("button", { name: "Make new codes" }).click()
  const codes = page.getByRole("list", { name: "New backup codes" })
  await expect(codes).toBeFocused()
  await expect(codes.getByRole("listitem")).toHaveCount(10)
  const saving = page.waitForEvent("download")
  await page.getByRole("button", { name: "Download" }).click()
  expect((await saving).suggestedFilename()).toBe("driftnet-backup-codes.txt")
  // Leaving now would lose them.
  await page.getByRole("link", { name: "Inbox" }).click()
  const leaving = page.getByRole("alertdialog", {
    name: "Leave without your new codes?",
  })
  await leaving.getByRole("button", { name: "Stay" }).click()
  await expect(codes).toBeFocused()
  // Out of the page altogether, the browser asks.
  const asks = page.waitForEvent("dialog")
  await page.evaluate(() => void setTimeout(() => window.location.reload()))
  const dialog = await asks
  expect(dialog.type()).toBe("beforeunload")
  await dialog.dismiss()
  await expect(codes).toBeVisible()
  await page.getByRole("button", { name: "I have saved them" }).click()
  await expect(page.getByText("10 of 10 backup codes left.")).toBeVisible()

  // Leaving all the same.
  await page.getByRole("button", { name: "Make new codes" }).click()
  await page.getByLabel("Your password", { exact: true }).fill(NEW_PASSWORD)
  await page.getByRole("button", { name: "Make new codes" }).click()
  await expect(codes).toBeFocused()
  await page.getByRole("link", { name: "Inbox" }).click()
  await leaving.getByRole("button", { name: "Leave" }).click()
  // On the new page, not back on the tab.
  await expect(page.getByRole("main", { name: "Inbox" })).toBeFocused()
  await expect(leaving).toBeHidden()
  await page.goBack()

  // A new password: the one of now has to be right.
  await page.getByRole("button", { name: "Change password" }).click()
  const now = page.getByLabel("Current password", { exact: true })
  await now.fill("not the password")
  await page.getByLabel("New password", { exact: true }).fill(LAST_PASSWORD)
  await page.getByRole("button", { name: "Save password" }).click()
  await expect(now).toHaveAccessibleDescription(
    "That’s not your current password."
  )
  await now.fill(NEW_PASSWORD)
  await page.getByRole("button", { name: "Save password" }).click()
  await expect(page.getByText(/^Password changed\./)).toBeVisible()

  // The other one is told as soon as it is looked at again.
  await other.page.reload()
  await other.page.waitForURL("/sign-in?next=%2F&why=signed-out")
  // This one stays in.
  expect((await call(page, origin, "session/current")).status()).toBe(200)
  await devices.getByRole("button", { name: "Sign out this device" }).click()
  await page.waitForURL("/sign-in")
  expect(complaints).toEqual([])
})
