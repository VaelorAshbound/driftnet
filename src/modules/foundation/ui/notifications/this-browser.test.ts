import { expect, test } from "vite-plus/test"
import { thisBrowser } from "./this-browser.ts"

test("a browser without push says so, and asks the owner nothing", async () => {
  const browser = thisBrowser({ navigator: {} } as never, "BA")
  expect(await browser.standing()).toEqual({ kind: "unsupported" })
  expect(await browser.turnOn(false)).toEqual({ kind: "unsupported" })
})
