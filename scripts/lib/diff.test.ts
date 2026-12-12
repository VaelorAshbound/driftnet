import { describe, expect, test } from "vite-plus/test"
import { execFileSync } from "node:child_process"
import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { baseRef, fileAt, parseDiff, workingDiff } from "./diff.ts"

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

describe("workingDiff can't be hidden by .gitattributes", () => {
  test("a -diff attribute still shows the changed lines", () => {
    const repo = mkdtempSync(join(tmpdir(), "guard-"))
    const run = (...args: string[]) =>
      execFileSync("git", ["-C", repo, ...args], { encoding: "utf8" })
    run("init", "-q")
    run("config", "user.email", "t@t")
    run("config", "user.name", "t")
    writeFileSync(join(repo, ".gitattributes"), "CONSTRAINTS.md -diff\n")
    writeFileSync(join(repo, "CONSTRAINTS.md"), "| PR size | at most 1000 |\n")
    run("add", ".")
    run("commit", "-qm", "base")
    writeFileSync(join(repo, "CONSTRAINTS.md"), "| PR size | at most 99999 |\n")
    const here = process.cwd()
    process.chdir(repo)
    try {
      const parsed = parseDiff(workingDiff("HEAD"))
      expect(parsed.added.map((l) => l.text)).toEqual([
        "| PR size | at most 99999 |",
      ])
      expect(parsed.binary).toEqual([])
    } finally {
      process.chdir(here)
    }
  })

  test("parseDiff lists files git calls binary", () => {
    const diff =
      "diff --git a/x.ts b/x.ts\nBinary files a/x.ts and b/x.ts differ"
    expect(parseDiff(diff).binary).toEqual(["x.ts"])
  })
})
