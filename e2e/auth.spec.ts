import { expect, test } from "@playwright/test"
import { apiFrom, owner, rightCode } from "./support/owner"

// DN-17, in the built Worker with a database of its own. The rest of the
// rules: test/sign-in.test.ts, test/session.test.ts.

test("password and code sign in, and signing out ends it", async ({
  request,
  baseURL,
}) => {
  const post = apiFrom(request, baseURL, "192.0.2.11")
  const { email, password } = owner()
  const current = "/api/rpc/foundation/session/current"
  expect((await post(current)).status()).toBe(401)

  const first = await post("/api/auth/sign-in/email", { email, password })
  expect(await first.json()).toMatchObject({ twoFactorRedirect: true })
  expect((await post(current)).status()).toBe(401)

  const code = rightCode()
  const second = await post("/api/auth/two-factor/verify-totp", { code })
  expect(second.status()).toBe(200)
  expect(await (await post(current)).json()).toMatchObject({
    json: { method: "password" },
  })

  await post("/api/auth/sign-out")
  expect((await post(current)).status()).toBe(401)
})

test("a wrong code is refused", async ({ request, baseURL }) => {
  const post = apiFrom(request, baseURL, "192.0.2.12")
  const { email, password } = owner()
  await post("/api/auth/sign-in/email", { email, password })
  const code = rightCode() === "000000" ? "000001" : "000000"
  const answer = await post("/api/auth/two-factor/verify-totp", { code })
  expect(answer.status()).toBe(401)
})

test("nobody can sign up", async ({ request, baseURL }) => {
  const post = apiFrom(request, baseURL, "192.0.2.13")
  const answer = await post("/api/auth/sign-up/email", {
    name: "Jordan Sample",
    email: "stranger@example.com",
    password: "correct horse battery",
  })
  expect(answer.status()).toBe(403)
})
