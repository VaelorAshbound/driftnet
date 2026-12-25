import { describe, expect, test } from "vite-plus/test"
import { countChangedLines, verdict } from "./pr-size.ts"

describe("PR size", () => {
  test("counts added and removed lines, not lockfiles or binaries", () => {
    const numstat = [
      "10\t5\tsrc/a.ts",
      "4000\t3000\tpnpm-lock.yaml",
      "-\t-\tpublic/icon.png",
      "1\t0\tdocs/a file.md",
    ].join("\n")
    expect(countChangedLines(numstat)).toBe(16)
  })

  test("nor Drizzle's snapshots, which hold the whole schema each time", () => {
    const numstat = [
      "1100\t0\tdb/migrations/meta/20261225001202_snapshot.json",
      "40\t0\tdb/migrations/20261225001202_push.sql",
      "7\t1\tdb/migrations/meta/_journal.json",
      "2\t0\tsrc/db/migrations/meta/1_snapshot.json",
    ].join("\n")
    expect(countChangedLines(numstat)).toBe(50)
  })

  test.each([
    [299, "ok"],
    [300, "warn"],
    [999, "warn"],
    [1000, "fail"],
  ] as const)("%i lines → %s", (lines, expected) => {
    expect(verdict(lines)).toBe(expected)
  })
})
