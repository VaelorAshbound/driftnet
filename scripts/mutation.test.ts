import { describe, expect, test } from "vite-plus/test"
import { GuardCannotRun } from "./lib/diff.ts"
import { criticalFiles, inPart, partFrom } from "./mutation.ts"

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

describe("in parts, side by side", () => {
  const files = [
    { path: "auth.ts", size: 5342 },
    { path: "adapter.ts", size: 1877 },
    { path: "cookie.ts", size: 1979 },
    { path: "second-step.ts", size: 4241 },
    { path: "server/auth.ts", size: 5452 },
  ]

  test.each([1, 2, 3, 5, 8])(
    "%i parts have every file between them, and none twice",
    (of) => {
      const parts = Array.from({ length: of }, (_, i) =>
        inPart(files, { part: i + 1, of })
      )
      expect(parts.flat().toSorted()).toEqual(
        files.map(({ path }) => path).toSorted()
      )
    }
  )

  test("the big files go apart, the small ones where there is room", () => {
    const parts = [1, 2, 3].map((part) => inPart(files, { part, of: 3 }))
    expect(parts).toEqual([
      ["server/auth.ts"],
      ["auth.ts", "adapter.ts"],
      ["second-step.ts", "cookie.ts"],
    ])
  })

  test("the same parts whatever order git lists the files in", () => {
    const same = [...files].reverse()
    expect(inPart(same, { part: 2, of: 3 })).toEqual(
      inPart(files, { part: 2, of: 3 })
    )
  })

  test("no --shard: one part, all of it", () => {
    expect(partFrom(["node", "mutation.ts"])).toEqual({ part: 1, of: 1 })
    expect(partFrom(["node", "mutation.ts", "--shard=2/3"])).toEqual({
      part: 2,
      of: 3,
    })
  })

  // A part nobody runs would let its files through unseen.
  test.each(["0/3", "4/3", "1/0", "2", "", "a/b", "1/3/5"])(
    "--shard=%s can't run",
    (value) => {
      expect(() => partFrom([`--shard=${value}`])).toThrow(GuardCannotRun)
    }
  )
})
