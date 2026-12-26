import { randomInt } from "node:crypto"
import { expect as soon, test, type Page } from "@playwright/test"
import { SIGNED_OUT, owner, rightCode } from "./support/owner"

// DN-18: passkeys with the real server and Chromium's own virtual device,
// which has a fingerprint reader that always says yes.

// As in sign-in.spec.ts: Turnstile takes a while the first time.
const expect = soon.configure({ timeout: 20_000 })

test.use(SIGNED_OUT)

/** Gives this browser a device with a fingerprint reader. `touch`: whether a
 *  finger is on it. */
async function device(page: Page) {
  const browser = await page.context().newCDPSession(page)
  await browser.send("WebAuthn.enable")
  const { authenticatorId } = await browser.send(
    "WebAuthn.addVirtualAuthenticator",
    {
      options: {
        protocol: "ctap2",
        transport: "internal",
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true,
      },
    }
  )
  const credentials = async () => {
    const answer = await browser.send("WebAuthn.getCredentials", {
      authenticatorId,
    })
    return answer.credentials
  }
  return {
    touch: (enabled: boolean) =>
      browser.send("WebAuthn.setAutomaticPresenceSimulation", {
        authenticatorId,
        enabled,
      }),
    passkeys: async () => (await credentials()).length,
    /** Their ids, as our server and the page write them. */
    ids: async () =>
      (await credentials()).map(({ credentialId }) =>
        Buffer.from(credentialId, "base64").toString("base64url")
      ),
  }
}

/** Tries count per network: each test comes from one of its own. */
async function open(page: Page, path = "/sign-in") {
  const network = () => randomInt(0x10000).toString(16)
  const ip = `2001:db8:${network()}:${network()}::1`
  await page.route("**/api/auth/**", (route) =>
    route.continue({
      headers: { ...route.request().headers(), "cf-connecting-ip": ip },
    })
  )
  await page.goto(path)
}

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true })
const box = (page: Page, name: string) =>
  page.getByRole("textbox", { name, exact: true })
const askPasskey = (page: Page) =>
  button(page, "Sign in with your passkey").click()

async function passwordAndCode(page: Page) {
  await box(page, "Email").fill(owner().email)
  await page.getByLabel("Password", { exact: true }).fill(owner().password)
  await button(page, "Sign in").click()
  await expect(box(page, "Code")).toBeFocused()
  await box(page, "Code").fill(await rightCode())
  await button(page, "Verify").click()
}

async function addAfterPassword(page: Page) {
  await open(page)
  await passwordAndCode(page)
  await expect(
    page.getByRole("heading", { name: "Use your fingerprint next time?" })
  ).toBeFocused()
  await button(page, "Add a passkey").click()
  await page.waitForURL("/")
}

async function signOut(page: Page, baseURL = "") {
  // Or the open page would notice, and go to the sign-in page by itself.
  await page.goto("about:blank")
  await page.request.post("/api/auth/sign-out", {
    data: {},
    headers: { origin: baseURL, "sec-fetch-site": "same-origin" },
  })
}

const session = (page: Page, baseURL = "") =>
  page.request.post("/api/rpc/foundation/session/current", {
    data: {},
    headers: { origin: baseURL, "sec-fetch-site": "same-origin" },
  })

test("add a passkey, sign out, and sign in with it", async ({
  page,
  baseURL,
}) => {
  const phone = await device(page)
  await addAfterPassword(page)
  expect(await phone.passkeys()).toBe(1)

  await signOut(page, baseURL)
  expect((await session(page, baseURL)).status()).toBe(401)
  // No finger yet: the email field's list waits, and nothing else happens.
  await phone.touch(false)
  await page.goto("/more/jobs")
  await expect(box(page, "Email")).toHaveAttribute(
    "autocomplete",
    "username webauthn"
  )
  await askPasskey(page)
  await expect(
    page.getByRole("heading", { name: "Check your device" })
  ).toBeFocused()
  await phone.touch(true)
  // Straight to where they were going: no code, no offer.
  await page.waitForURL("/more/jobs")
  expect((await session(page, baseURL)).status()).toBe(200)
})

test("add one on its page, name it, and remove it", async ({ page }) => {
  const phone = await device(page)
  await open(page)
  await passwordAndCode(page)
  await button(page, "Not now").click()
  await page.waitForURL("/")

  await page.goto("/more/devices")
  await button(page, "Add a passkey on this device").click()
  await expect(box(page, "Passkey name")).toBeFocused()
  expect(await phone.passkeys()).toBe(1)
  const name = `Phone ${randomInt(0x10000)}`
  await box(page, "Passkey name").fill(name)
  await button(page, "Save").click()
  await expect(button(page, `Rename ${name}`)).toBeFocused()

  // A slow device: the page may not say that it is done before the device is.
  const own = await phone.ids()
  const heard: string[] = []
  await page.exposeFunction("hear", (what: string) => void heard.push(what))
  await page.addInitScript(() => {
    const { hear } = window as unknown as {
      hear: (what: string) => Promise<void>
    }
    type Which = { credentialId: string }
    const api = PublicKeyCredential as unknown as {
      signalUnknownCredential: (which: Which) => Promise<void>
    }
    const real = api.signalUnknownCredential.bind(api)
    api.signalUnknownCredential = async (which) => {
      await hear(which.credentialId)
      await new Promise((done) => setTimeout(done, 300))
      await real(which).then(
        () => hear("forgotten"),
        (error: Error) => hear(`${error.name}: ${error.message}`)
      )
    }
  })
  await page.reload()
  await button(page, `Remove ${name}`).click()
  const dialog = page.getByRole("alertdialog", { name: `Remove ${name}?` })
  await dialog.getByRole("button", { name: "Remove passkey" }).click()
  await expect(page.getByText(`${name} removed.`)).toBeVisible()
  // Its own passkey, not the one that another device added meanwhile.
  expect(heard).toEqual([...own, "forgotten"])
  await page.reload()
  await expect(button(page, "Add a passkey on this device")).toBeEnabled()
  await expect(page.getByText(name)).toHaveCount(0)
  // The device forgot it as well.
  await expect.poll(phone.passkeys).toBe(0)
})

test("the email field's own list signs in too", async ({ page, baseURL }) => {
  const phone = await device(page)
  await addAfterPassword(page)
  await signOut(page, baseURL)
  // With a finger on the reader, Chromium's device chooses from the list by
  // itself: nothing is pressed, and the page may be gone before it's loaded.
  await phone.touch(true)
  await page.goto("/sign-in", { waitUntil: "commit" })
  await page.waitForURL("/")
  expect((await session(page, baseURL)).status()).toBe(200)
})

test("on a phone the fingerprint waits where the reader is", async ({
  page,
}, info) => {
  const phone = await device(page)
  await phone.touch(false)
  await open(page)
  await askPasskey(page)
  const inCard = page.locator("[data-slot=finger-in-card]")
  const spot = page.locator("[data-slot=finger-spot]")
  if (info.project.name === "chromium") {
    await expect(inCard).toBeVisible()
    await expect(spot).toBeHidden()
    return
  }
  await expect(spot).toBeVisible()
  await expect(inCard).toBeHidden()
  const { width, height } = page.viewportSize() ?? { width: 0, height: 0 }
  const at = await spot.boundingBox()
  const card = await page.locator("[data-slot=card]").boundingBox()
  if (!at || !card)
    throw new Error(`not drawn: the ${at ? "card" : "spot"}, ${page.url()}`)
  // The middle of the reader (finger-spot.tsx).
  expect(at.x + at.width / 2).toBeCloseTo(width / 2, 0)
  expect(at.y + at.height / 2).toBeCloseTo(height - 189, 0)
  expect(at.y).toBeGreaterThan(card.y + card.height)
})

test("Cancel, and a device without the passkey", async ({ page }) => {
  const phone = await device(page)
  await phone.touch(false)
  await open(page)
  await askPasskey(page)
  await button(page, "Cancel").click()
  await expect(page.getByText(/^Nothing changed\./)).toBeVisible()
  await expect(button(page, "Sign in with your passkey")).toBeFocused()

  // The browser says no more than that it didn't work.
  await phone.touch(true)
  await askPasskey(page)
  await expect(page.getByText(/^Nothing changed\./)).toBeVisible()
  await expect(page).toHaveURL("/sign-in")
})
