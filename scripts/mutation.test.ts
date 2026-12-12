import { describe, expect, test } from "vite-plus/test"
import { criticalFiles } from "./mutation.ts"

const CRITICAL = ["src/modules/foundation/ai-spend/**/*.ts"]

describe("mutation gate", () => {
  test("picks changed files under a critical path, never their tests", () => {
    expect(
      criticalFiles(
        [
          "src/modules/foundation/ai-spend/cap.ts",
          "src/modules/foundation/ai-spend/cap.test.ts",
          "src/modules/leads/index.ts",
        ],
        CRITICAL
      )
    ).toEqual(["src/modules/foundation/ai-spend/cap.ts"])
  })

  test("nothing critical changed: nothing to mutate", () => {
    expect(criticalFiles(["README.md"], CRITICAL)).toEqual([])
  })
})
