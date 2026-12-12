import { describe, expect, test } from "vite-plus/test"
import { baseRef, fileAt, parseDiff } from "./diff.ts"

describe("base ref", () => {
  test("--base wins over the environment", () => {
    expect(
      baseRef(["node", "x", "--base", "feat/a"], {
        CONSTRAINTS_BASE: "origin/b",
      })
    ).toBe("feat/a")
  })

  test("CI sets CONSTRAINTS_BASE to the PR's base branch", () => {
    expect(baseRef(["node", "x"], { CONSTRAINTS_BASE: "origin/feat/b" })).toBe(
      "origin/feat/b"
    )
  })

  test("--base without a ref cannot run", () => {
    expect(() => baseRef(["node", "x", "--base"], {})).toThrow(
      "--base needs a ref"
    )
  })
})

describe("diff parsing", () => {
  test("tracks new line numbers and deleted files", () => {
    const diff = [
      "diff --git a/src/a.ts b/src/a.ts",
      "--- a/src/a.ts",
      "+++ b/src/a.ts",
      "@@ -3,1 +10,2 @@",
      "-old",
      "+new one",
      "++i",
      "diff --git a/src/b.ts b/src/b.ts",
      "--- a/src/b.ts",
      "+++ /dev/null",
      "@@ -1 +0,0 @@",
      "-gone",
    ].join("\n")
    const parsed = parseDiff(diff)
    expect(parsed.added).toEqual([
      { file: "src/a.ts", text: "new one", line: 10 },
      { file: "src/a.ts", text: "+i", line: 11 },
    ])
    expect(parsed.deleted).toEqual(["src/b.ts"])
    expect(parsed.removed.map((l) => l.file)).toEqual(["src/a.ts", "src/b.ts"])
  })
})

describe("fileAt", () => {
  test("reads a file at a commit, or empty when it wasn't there", () => {
    expect(fileAt("HEAD", "package.json")).toContain('"name"')
    expect(fileAt("HEAD", "no/such/file.md")).toBe("")
  })

  test("reads from the repo root wherever it runs", () => {
    const here = process.cwd()
    process.chdir("scripts")
    try {
      expect(fileAt("HEAD", "package.json")).toContain('"name"')
    } finally {
      process.chdir(here)
    }
  })
})
