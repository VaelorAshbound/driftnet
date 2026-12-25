import { expect, test } from "vite-plus/test"
import { pageGoes, unlessGoing } from "./leaving.ts"

test("the browser asks for what you typed, until the page is replaced", () => {
  let typed = false
  const asks = unlessGoing(() => typed)
  expect(asks()).toBe(false)
  typed = true
  expect(asks()).toBe(true)
  pageGoes()
  expect(asks()).toBe(false)
})
