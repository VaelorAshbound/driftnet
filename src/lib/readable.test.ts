import { expect, test } from "vite-plus/test"
import { isReadable } from "./readable.ts"

test.each([
  ["Jordan", true],
  ["7", true],
  ["…", true],
  ["🙂", true],
  ["", false],
  [" \n", false],
  ["\u200B\u2060", false],
  ["Jordan \uD83D", false],
])("%j is readable: %s", (text, is) => {
  expect(isReadable(text)).toBe(is)
})
