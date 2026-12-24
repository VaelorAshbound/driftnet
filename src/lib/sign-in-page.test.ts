import { describe, expect, test } from "vite-plus/test"
import { isOpenToAll, pageAfter, signInFor } from "./sign-in-page"

const ORIGIN = "https://app.example.test"
/** Where someone ends who wanted `page` and signs in. */
const after = (page: string) =>
  pageAfter(new URL(signInFor(page), ORIGIN).search, ORIGIN)

test("sign-in's address says where you were going", () => {
  expect(signInFor("/leads?tab=new&q=a b")).toBe(
    "/sign-in?next=%2Fleads%3Ftab%3Dnew%26q%3Da+b"
  )
  expect(signInFor()).toBe("/sign-in")
  expect(signInFor("/", "signed-out")).toBe("/sign-in?next=%2F&why=signed-out")
})

test("and what to tell you there", () => {
  expect(signInFor(undefined, "password-saved")).toBe(
    "/sign-in?why=password-saved"
  )
})

test("open to all: the sign-in page, and where links in our mails lead", () => {
  for (const page of ["/sign-in", "/reset-password", "/confirm-email"])
    expect(isOpenToAll(page)).toBe(true)
  for (const page of ["/", "/reset-password/", "/confirm-email/x", "/more"])
    expect(isOpenToAll(page)).toBe(false)
})

describe("pageAfter", () => {
  test.each([
    "/",
    "/more/jobs",
    "/leads?tab=new&q=a%20b",
    "/spike/push?from=push",
  ])("back to %s", (page) => {
    expect(after(page)).toBe(`${ORIGIN}${page}`)
  })

  // The address is anyone's to write: a link to our own sign-in page must
  // never end on another site.
  test.each([
    "https://evil.example/",
    "//evil.example",
    "/\\evil.example",
    "\\\\evil.example",
    "/\t/evil.example",
    "javascript:alert(1)",
    "data:text/html,hello",
    "http://app.example.test/",
    "https://app.example.test:8443/",
    "https://app.example.test@evil.example/",
    "http://[",
    // Of our origin, and still no page.
    `blob:${ORIGIN}/x`,
  ])("not to %j", (page) => {
    expect(after(page)).toBe(`${ORIGIN}/`)
  })

  test.each(["/.//evil.example", "https:evil.example"])(
    "%s only looks like another site",
    (page) => {
      expect(new URL(after(page)).origin).toBe(ORIGIN)
    }
  )

  test("nor to the sign-in page again", () => {
    expect(after("/sign-in")).toBe(`${ORIGIN}/`)
    expect(after("/sign-in/?next=%2Fsign-in")).toBe(`${ORIGIN}/`)
    expect(pageAfter("", ORIGIN)).toBe(`${ORIGIN}/`)
  })
})
