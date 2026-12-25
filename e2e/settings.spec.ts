import { readFileSync } from "node:fs"
import AxeBuilder from "@axe-core/playwright"
import { expect, type Page } from "@playwright/test"
import { open, SCREENS } from "./screens"
import { test } from "./support/own-app"

// DN-22: Settings on the built Worker. What each answer does:
// src/modules/foundation/ui/settings/section-page.test.ts.
const field = (page: Page, name: string) =>
  page.getByRole("textbox", { name, exact: true })
const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true })

test("saved on one device while another has it open: nothing is lost", async ({
  browser,
  app: { origin, signedIn },
}) => {
  const device = () =>
    browser.newContext({
      baseURL: origin,
      storageState: signedIn,
      viewport: { width: 412, height: 869 },
    })
  const [first, second] = [await device(), await device()]
  const here = await first.newPage()
  const there = await second.newPage()
  const complaints: string[] = []
  here.on("pageerror", (error) => complaints.push(error.message))

  await open(here, "/more/settings")
  await here.getByRole("link", { name: /^Identity/ }).click()
  await expect(here).toHaveURL("/more/settings/identity")
  await expect(here.getByRole("heading", { level: 1 })).toBeFocused()
  await open(there, "/more/settings/identity")
  for (const page of [here, there])
    await expect(field(page, "Brand")).toBeVisible()

  await field(there, "Public name").fill("Vaelor Ashbound")
  await field(there, "Brand").fill("Theirs")
  await button(there, "Save").click()
  await expect(there.getByText("Saved", { exact: true })).toBeFocused()

  await field(here, "Public name").fill("Vaelor Ashbound")
  await field(here, "Brand").fill("Mine")
  await button(here, "Save").click()
  await expect(
    here.getByRole("heading", {
      name: "This section changed on another device",
    })
  ).toBeFocused()
  await expect(here.getByRole("definition")).toHaveText(["Theirs", "Mine"])
  await expect(field(here, "Brand")).toHaveValue("Mine")
  const { violations } = await new AxeBuilder({ page: here }).analyze()
  expect(violations).toEqual([])
  await button(here, "Keep mine").click()
  await expect(here.getByText("Saved", { exact: true })).toBeFocused()
  await there.reload()
  await expect(field(there, "Brand")).toHaveValue("Mine")

  // Leaving with something typed asks first.
  await field(here, "Brand").fill("Not saved")
  await here.getByRole("link", { name: "Back to Settings" }).click()
  const question = here.getByRole("alertdialog")
  await expect(question).toBeVisible()
  await question.getByRole("button", { name: "Keep editing" }).click()
  await expect(question).toBeHidden()
  await expect(field(here, "Brand")).toHaveValue("Not saved")
  await here.getByRole("link", { name: "Back to Settings" }).click()
  await question.getByRole("button", { name: "Discard changes" }).click()
  await expect(here).toHaveURL("/more/settings")
  await expect(here.getByRole("link", { name: /^Identity/ })).toContainText(
    "Vaelor Ashbound · Mine"
  )
  await expect(here.getByText("1 of 6 set")).toBeVisible()

  // No such section.
  const answer = await here.goto("/more/settings/no-such-section")
  expect(answer?.status()).toBe(404)
  expect(complaints).toEqual([])
  await first.close()
  await second.close()
})

// DN-51: it left for the sign-in page, and the text was gone.
test("signed out with something typed: it stays, with a way to sign in", async ({
  browser,
  app: { origin, signedIn },
}) => {
  const owner = await browser.newContext({
    baseURL: origin,
    storageState: signedIn,
    viewport: { width: 412, height: 869 },
    serviceWorkers: "block",
  })
  const page = await owner.newPage()
  await open(page, "/more/settings/company")
  const name = page.getByRole("textbox").first()
  await name.fill("Example Studio Ltd")
  // Signed out from another device; the page asks when you come back to it.
  let isSignedIn = false
  await page.route("**/api/rpc/foundation/session/current", (route) =>
    route.fulfill({ status: isSignedIn ? 200 : 401, body: "{}" })
  )
  const comeBack = () =>
    page.evaluate(() => {
      const now = Date.now()
      Date.now = () => now + 6 * 60_000
      document.dispatchEvent(new Event("visibilitychange"))
    })
  await comeBack()
  const signIn = page.getByRole("link", { name: "Sign in, in a new tab" })
  await expect(signIn).toBeVisible()
  await expect(signIn).toHaveAttribute("href", "/sign-in")
  await expect(signIn).toHaveAttribute("target", "_blank")
  await expect(name).toHaveValue("Example Studio Ltd")
  await expect(page).toHaveURL("/more/settings/company")
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations).toEqual([])

  isSignedIn = true
  await comeBack()
  await expect(signIn).toBeHidden()

  // Nothing typed: there is nothing to stay for.
  await button(page, "Discard").click()
  isSignedIn = false
  await comeBack()
  await expect(page).toHaveURL(
    "/sign-in?next=%2Fmore%2Fsettings%2Fcompany&why=signed-out"
  )
  await owner.close()
})

test("the legal name is on its own page, and nowhere else", async ({
  browser,
  playwright,
  app: { origin, signedIn },
}) => {
  const LEGAL = "Jordan Sample"
  const owner = await browser.newContext({
    baseURL: origin,
    storageState: signedIn,
  })
  const page = await owner.newPage()
  await open(page, "/more/settings/legal")
  await field(page, "Legal name").fill(LEGAL)
  await button(page, "Save").click()
  await expect(page.getByText("Saved", { exact: true })).toBeFocused()
  await page.reload()
  await expect(field(page, "Legal name")).toHaveValue(LEGAL)

  // Not on a page, as a visitor or as the owner, nor in what they load.
  const visitor = await playwright.request.newContext({ baseURL: origin })
  const paths = [
    ...Object.keys(SCREENS),
    "/more/settings/legal",
    "/more/settings/company",
    "/api/health",
    "/manifest.webmanifest",
    "/robots.txt",
  ]
  for (const who of [visitor, owner.request])
    for (const path of paths) {
      const text = await (await who.get(path)).text()
      expect(text, path).not.toContain(LEGAL)
    }
  const settings = await owner.request.post(
    "/api/rpc/foundation/settings/get",
    {
      headers: { origin },
      data: {},
    }
  )
  expect(settings.status()).toBe(200)
  const text = await settings.text()
  expect(text).toContain('"isLegalNameSet":true')
  expect(text).not.toContain(LEGAL)

  // In sight, the list says only that it is set.
  await open(page, "/more/settings")
  await expect(page.getByRole("link", { name: /^Legal name/ })).toContainText(
    "Only in proposals, contracts and invoices."
  )
  await expect(page.getByText(LEGAL)).toHaveCount(0)

  // Wide, the preview is in the side column, level with the form.
  await open(page, "/more/settings/company")
  const preview = page.getByRole("region", { name: "Preview" })
  await expect(preview).toBeVisible()
  expect(await preview.boundingBox()).toMatchObject({
    x: 928,
    y: 84,
    width: 320,
  })
  // In sight for the last field too.
  await page
    .getByRole("textbox", { name: "Team line optional" })
    .scrollIntoViewIfNeeded()
  await page.evaluate(() => scrollTo(0, document.body.scrollHeight))
  await expect(preview.getByRole("heading", { level: 2 })).toBeInViewport()
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations).toEqual([])

  // And our own log.
  const folder = signedIn.slice(0, signedIn.lastIndexOf("/"))
  const log = readFileSync(`${folder}/server.log`, "utf8")
  expect(log).toContain("foundation.settings.updated")
  expect(log).not.toContain(LEGAL)
  await visitor.dispose()
  await owner.close()
})
