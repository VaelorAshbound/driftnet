import { randomInt } from "node:crypto"
import { expect as soon, test, type Page } from "@playwright/test"
import { SIGNED_OUT, owner, rightCode } from "./support/owner"

// DN-17: the sign-in screen with the real server, and Turnstile with
// Cloudflare's test key: its real script and frame, which always say yes.

// Asking Cloudflare from a browser that never has takes over four seconds of
// the usual five. The screen itself waits up to 20 (ask.ts).
const expect = soon.configure({ timeout: 20_000 })

test.use(SIGNED_OUT)

/** Opens the page from an address of its own (five tries a minute count per
 *  network), and lists what the browser complains about. */
async function open(page: Page, path = "/sign-in") {
  const network = () => randomInt(0x10000).toString(16)
  const ip = `2001:db8:${network()}:${network()}::1`
  const complaints: string[] = []
  page.on("pageerror", (error) => complaints.push(error.message))
  await page.exposeFunction("complain", (text: string) => complaints.push(text))
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      const { complain } = window as unknown as {
        complain: (text: string) => void
      }
      complain(`${event.violatedDirective}: ${event.blockedURI}`)
    })
  })
  await page.route("**/api/auth/**", (route) =>
    route.continue({
      headers: { ...route.request().headers(), "cf-connecting-ip": ip },
    })
  )
  await page.goto(path)
  return complaints
}

const box = (page: Page, name: string) =>
  page.getByRole("textbox", { name, exact: true })

async function sendPassword(page: Page, password: string) {
  await box(page, "Email").fill(owner().email)
  await page.getByLabel("Password", { exact: true }).fill(password)
  await page.getByRole("button", { name: "Sign in", exact: true }).click()
}

const session = (page: Page, baseURL = "") =>
  page.request.post("/api/rpc/foundation/session/current", {
    data: {},
    headers: { origin: baseURL, "sec-fetch-site": "same-origin" },
  })

test("password, then code, then the app", async ({ page, baseURL }) => {
  const complaints = await open(page)
  await sendPassword(page, "not the password")
  await expect(page.getByText("Email or password is wrong.")).toBeVisible()

  await sendPassword(page, owner().password)
  await expect(box(page, "Code")).toBeFocused()
  expect((await session(page, baseURL)).status()).toBe(401)

  await box(page, "Code").fill(await rightCode())
  await page.getByRole("button", { name: "Verify" }).click()
  await page.waitForURL("/")
  expect((await session(page, baseURL)).status()).toBe(200)
  expect(complaints).toEqual([])
})

test("a backup code does too, on the way to a page", async ({
  page,
  baseURL,
}, info) => {
  await open(page, "/more/jobs")
  await sendPassword(page, owner().password)
  await page.getByRole("button", { name: "Use a backup code instead" }).click()
  // Each works once, and both projects come by here.
  const mine = info.project.name === "chromium" ? 0 : 1
  await box(page, "Backup code").fill(owner().backupCodes[mine] ?? "")
  await page.keyboard.press("Enter")
  // Where they were going in the first place.
  await page.waitForURL("/more/jobs")
  expect((await session(page, baseURL)).status()).toBe(200)
})

test("without a connection it says so, until it's back", async ({ page }) => {
  await open(page)
  const button = page.getByRole("button", { name: "Sign in", exact: true })
  await expect(button).toBeEnabled()
  await page.context().setOffline(true)
  await expect(page.getByRole("status")).toHaveText(
    "Signing in needs a connection."
  )
  await expect(button).toBeDisabled()
  await page.context().setOffline(false)
  await expect(page.getByRole("status")).toBeEmpty()
  await expect(button).toBeEnabled()
})
