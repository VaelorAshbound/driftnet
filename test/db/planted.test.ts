import { expect, test } from "vite-plus/test"

// Planted for DN-83: this pull request is never merged. It shows that a red
// database test blocks a merge.
test("fails on purpose", () => {
  expect("a red database test").toBe("no merge")
})
