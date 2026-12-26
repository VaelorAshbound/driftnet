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
  // Letters and a sign that are drawn as nothing.
  ["\u3164", false],
  ["\u115F \u1160", false],
  ["\uFFA0\u2800", false],
  ["\u{1D159}", false],
  ["\u{13441}\u{13442}", false],
  ["\uFFFC", false],
  ["\u{1D11E}", true],
  ["\u{13000}", true],
  ["\u3164Jordan", true],
])("%j is readable: %s", (text, is) => {
  expect(isReadable(text)).toBe(is)
})
