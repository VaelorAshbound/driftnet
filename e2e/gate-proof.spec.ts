import { expect, test } from "@playwright/test"

test("DN-38 proof: this fails, so the merge must be blocked", () => {
  expect("a failing part").toBe("blocks the merge")
})
