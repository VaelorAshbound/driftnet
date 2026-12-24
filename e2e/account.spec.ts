import { expect as soon, type Browser, type Page } from "@playwright/test"
import { open } from "./screens"
import { SIGNED_OUT } from "./support/owner"
import { test } from "./support/own-app"

// DN-19: a forgotten password and a new email, from the mail to the end, with
// the real server and a Resend of our own. One after the other: there is one
// owner. The rules themselves: test/account.test.ts, test/change-email.test.ts.
test.describe.configure({ mode: "serial" })

// Turnstile's own script takes a while the first time (sign-in.spec.ts).
const expect = soon.configure({ timeout: 20_000 })

const NEW_PASSWORD = "a better horse battery"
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
