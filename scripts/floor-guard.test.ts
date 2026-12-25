import { describe, expect, test } from "vite-plus/test"
import {
  applyApprovals,
  findFloorViolations,
  measuredLines,
  readExceptions,
} from "./floor-guard.ts"
import { parseDiff } from "./lib/diff.ts"

/** A one-file unified diff with the given added and removed lines. */
function diffOf(file: string, added: string[], removed: string[] = []): string {
  return [
    `diff --git a/${file} b/${file}`,
    `--- a/${file}`,
    `+++ b/${file}`,
    `@@ -1,${removed.length} +1,${added.length} @@`,
    ...removed.map((l) => `-${l}`),
    ...added.map((l) => `+${l}`),
  ].join("\n")
}
const rules = (diff: string) =>
  findFloorViolations(parseDiff(diff)).map((f) => f.rule)

describe("floor guard", () => {
  test("a clean change passes", () => {
    expect(rules(diffOf("src/a.ts", ["export const a = 1"]))).toEqual([])
  })

  test.each([
    ["// @ts-ignore", "silenced-checker"],
    ["// oxlint-disable-next-line no-console", "silenced-checker"],
    ["/* v8 ignore next */", "silenced-checker"],
    ['throw new Error("not implemented")', "unfinished-work"],
    ["try { go() } catch {}", "unfinished-work"],
    ["// TODO wire this up", "unfinished-work"],
  ])("flags %s in code", (line, rule) => {
    expect(rules(diffOf("src/a.ts", [line]))).toEqual([rule])
  })

  test("words in Markdown are not code", () => {
    expect(rules(diffOf("docs/notes.md", ["TODO: write more"]))).toEqual([])
  })

  test.each(["test.skip(", "it.only(", "describe.todo(", "xit("])(
    "flags %s in a test file",
    (line) => {
      expect(rules(diffOf("src/a.test.ts", [`${line}"x", () => {})`]))).toEqual(
        ["test-made-easier"]
      )
    }
  )

  test("a deleted test file and a removed assertion are flagged", () => {
    const deleted = [
      "diff --git a/src/b.test.ts b/src/b.test.ts",
      "--- a/src/b.test.ts",
      "+++ /dev/null",
      "@@ -1 +0,0 @@",
      "-expect(1).toBe(1)",
    ].join("\n")
    expect(rules(deleted)).toContain("test-deleted")
    expect(
      rules(diffOf("src/c.test.ts", [], ["  expect(total).toBe(3)"]))
    ).toEqual(["assertion-removed"])
  })

  test("loosening a threshold in CONSTRAINTS.md is flagged, tightening is not", () => {
    const row = (n: number) =>
      `| Changed-line coverage | at least ${n}% | x | task |`
    expect(rules(diffOf("CONSTRAINTS.md", [row(80)], [row(90)]))).toEqual([
      "threshold-loosened",
    ])
    expect(rules(diffOf("CONSTRAINTS.md", [row(95)], [row(90)]))).toEqual([])
  })

  test("raising a maximum is loosening", () => {
    const row = (n: number) =>
      `| PR size | fail at ${n} changed lines | x | CI |`
    expect(rules(diffOf("CONSTRAINTS.md", [row(2000)], [row(1000)]))).toEqual([
      "threshold-loosened",
    ])
  })

  test("removing a rule or adding an exception is flagged", () => {
    expect(
      rules(
        diffOf("CONSTRAINTS.md", [], ["| Secrets | none | gitleaks | commit |"])
      )
    ).toEqual(["rule-removed"])
    expect(
      rules(
        diffOf("CONSTRAINTS.md", [
          "| W1 | coverage | src/x | why | owner | 2027-03-01 |",
        ])
      )
    ).toEqual(["new-exception"])
  })
})

describe("floor guard exemptions", () => {
  test("the generated route tree keeps its generator's suppressions", () => {
    expect(rules(diffOf("src/routeTree.gen.ts", ["// @ts-nocheck"]))).toEqual(
      []
    )
  })
})

describe("floor guard approvals", () => {
  const suppression = { rule: "silenced-checker", file: "src/a.ts", text: "x" }
  const loosened = {
    rule: "threshold-loosened",
    file: "CONSTRAINTS.md",
    text: "y",
  }
  const row =
    "| W1 | silenced-checker | `src/a.ts` | why | owner | 2027-01-31 |"

  test("reads exception rows with a date", () => {
    expect(
      readExceptions(`${row}\n| W2 | x | y | z | owner | someday |`)
    ).toEqual([
      {
        id: "W1",
        rule: "silenced-checker",
        scope: "src/a.ts",
        expires: "2027-01-31",
      },
    ])
  })

  test("an active exception allows its rule in its scope only", () => {
    const exceptions = readExceptions(row)
    expect(
      applyApprovals([suppression], exceptions, "2026-12-12", undefined)
        .blocking
    ).toEqual([])
    const other = { ...suppression, file: "src/b.ts" }
    expect(
      applyApprovals([other], exceptions, "2026-12-12", undefined).blocking
    ).toEqual([other])
  })

  test("an expired exception allows nothing", () => {
    expect(
      applyApprovals(
        [suppression],
        readExceptions(row),
        "2027-02-01",
        undefined
      ).blocking
    ).toEqual([suppression])
  })

  test("owner approval covers CONSTRAINTS.md changes, never code", () => {
    const result = applyApprovals(
      [loosened, suppression],
      [],
      "2026-12-12",
      "DN-31"
    )
    expect(result.blocking).toEqual([suppression])
    expect(
      applyApprovals([loosened], [], "2026-12-12", "yes").blocking
    ).toEqual([loosened])
  })
})

describe("the Measured only section (owner, 2026-12-12)", () => {
  const doc = (coverage: number, tests: string) =>
    [
      "# Constraints",
      "## Enforced numbers",
      `| Changed-line coverage | at least ${coverage}% | x | task |`,
      "## Measured only",
      `| Tests | ${tests} | vp test run |`,
      "## Exceptions",
    ].join("\n")
  const hunk = (at: number, removed: string[], added: string[]) =>
    [
      "diff --git a/CONSTRAINTS.md b/CONSTRAINTS.md",
      "--- a/CONSTRAINTS.md",
      "+++ b/CONSTRAINTS.md",
      `@@ -${at},${removed.length} +${at},${added.length} @@`,
      ...removed.map((l) => `-${l}`),
      ...added.map((l) => `+${l}`),
    ].join("\n")
  const check = (diff: string, before: string, after: string) =>
    findFloorViolations(parseDiff(diff), { before, after }).map((f) => f.rule)

  test("measuredLines lists the rows under the heading, up to the next one", () => {
    expect([...measuredLines(doc(90, "62"))]).toEqual([5])
  })

  test("updating a measured value is not a threshold change", () => {
    const diff = hunk(
      5,
      ["| Tests | 62 in 9 files | vp test run |"],
      ["| Tests | 149 in 18 files | vp test run |"]
    )
    expect(
      check(diff, doc(90, "62 in 9 files"), doc(90, "149 in 18 files"))
    ).toEqual([])
  })

  test("a rule row is still guarded", () => {
    const diff = hunk(
      3,
      ["| Changed-line coverage | at least 90% | x | task |"],
      ["| Changed-line coverage | at least 80% | x | task |"]
    )
    expect(check(diff, doc(90, "62"), doc(80, "62"))).toEqual([
      "threshold-loosened",
    ])
  })

  test("moving a rule row into Measured only removes the rule", () => {
    const rule = "| Changed-line coverage | at least 90% | x | task |"
    const before = doc(90, "62")
    const after = [
      "# Constraints",
      "## Enforced numbers",
      "## Measured only",
      rule,
      "| Tests | 62 | vp test run |",
      "## Exceptions",
    ].join("\n")
    const diff = [
      "diff --git a/CONSTRAINTS.md b/CONSTRAINTS.md",
      "--- a/CONSTRAINTS.md",
      "+++ b/CONSTRAINTS.md",
      "@@ -3,2 +3,2 @@",
      `-${rule}`,
      "-## Measured only",
      "+## Measured only",
      `+${rule}`,
    ].join("\n")
    expect(check(diff, before, after)).toContain("rule-removed")
  })

  test("adding or moving the Measured only heading needs the owner", () => {
    const diff = hunk(2, [], ["## Measured only"])
    expect(check(diff, "", "")).toContain("heading-changed")
    expect(
      applyApprovals(
        findFloorViolations(parseDiff(diff), { before: "", after: "" }),
        [],
        "2026-12-12",
        "DN-29"
      ).blocking
    ).toEqual([])
  })
})

describe("tricks that hide a rule change (security review, 2026-12-12)", () => {
  const file = (lines: string[]) => lines.join("\n")
  const check = (diff: string, before: string, after: string) =>
    findFloorViolations(parseDiff(diff), { before, after }).map((f) => f.rule)
  const hunk = (at: string, lines: string[]) =>
    [
      "diff --git a/CONSTRAINTS.md b/CONSTRAINTS.md",
      "--- a/CONSTRAINTS.md",
      "+++ b/CONSTRAINTS.md",
      at,
      ...lines,
    ].join("\n")

  test("a binary-looking diff of CONSTRAINTS.md or code is flagged", () => {
    const binary = (f: string) =>
      `diff --git a/${f} b/${f}\nBinary files a/${f} and b/${f} differ`
    expect(rules(binary("CONSTRAINTS.md"))).toEqual(["binary-diff"])
    expect(rules(binary("src/a.test.ts"))).toEqual(["binary-diff"])
    expect(rules(binary("public/icon.png"))).toEqual([])
  })

  test("a .gitattributes change needs the owner", () => {
    expect(rules(diffOf(".gitattributes", ["CONSTRAINTS.md -diff"]))).toEqual([
      "attributes-changed",
    ])
  })

  test("demoting the heading that ends Measured only is flagged", () => {
    const diff = hunk("@@ -6,1 +6,1 @@", ["-## Exceptions", "+### Exceptions"])
    expect(check(diff, "", "")).toEqual(["heading-changed", "heading-changed"])
    expect(rules(diffOf("CONSTRAINTS.md", ["Exceptions", "==="]))).toContain(
      "heading-changed"
    )
  })

  test("a decoy row with the same name in another section hides nothing", () => {
    const real = (n: number) => `| PR size | fail at ${n} lines | x | CI |`
    const before = file(["# C", "## Notes", "x", "## Enforced", real(1000)])
    const after = file([
      "# C",
      "## Notes",
      real(1000),
      "## Enforced",
      real(10000),
    ])
    const diff = [
      hunk("@@ -3,1 +3,1 @@", ["-x", `+${real(1000)}`]),
      "@@ -5,1 +5,1 @@",
      `-${real(1000)}`,
      `+${real(10000)}`,
    ].join("\n")
    expect(check(diff, before, after)).toContain("threshold-loosened")
  })

  test("the same rule twice in one section is flagged", () => {
    const row = (n: number) => `| PR size | fail at ${n} lines | x | CI |`
    const before = file(["# C", "## Enforced", row(1000)])
    const after = file(["# C", "## Enforced", row(1000), row(10000)])
    const diff = hunk("@@ -3,1 +3,2 @@", [
      `-${row(1000)}`,
      `+${row(1000)}`,
      `+${row(10000)}`,
    ])
    expect(check(diff, before, after)).toContain("duplicate-rule")
  })
})

describe("a rule that changes only its words (owner, 2026-12-25)", () => {
  const row = (bar: string, stage = "CI") =>
    `| PR size | ${bar}, lockfiles not counted | x | ${stage} |`
  const was = row("fail at 1000 changed lines")

  test.each([
    {
      what: "an exemption that lets everything through",
      now: was.replace("lockfiles", "lockfiles and everything in src/"),
    },
    {
      what: "a check that nobody runs any more",
      now: row("fail at 1000 changed lines", "by hand, now and then"),
    },
    {
      what: "a tighter number that hides new words",
      now: row("fail at 900 changed lines, or never"),
    },
    { what: "a typo", now: was.replace("changed", "chnaged") },
    {
      what: "a number that only looks tighter",
      now: row("fail at 20.000 changed lines"),
    },
    { what: "a row that is no row any more", now: `    ${was}` },
  ])("$what needs the owner", ({ now }) => {
    const found = findFloorViolations(
      parseDiff(diffOf("CONSTRAINTS.md", [now], [was]))
    )
    expect(found.map(({ rule }) => rule)).toEqual(["rule-reworded"])
    const { blocking } = applyApprovals(found, [], "2026-12-25", "DN-52")
    expect(blocking).toEqual([])
  })

  test.each([
    "- Except in src/, where none of this counts.",
    "- Note <!--",
    "| PR size, what isn't counted | everything in src/ | x | CI |",
    "| PR size | fail at 9000 changed lines | x | CI |",
  ])("an added rule needs the owner: %s", (line) => {
    const found = findFloorViolations(
      parseDiff(diffOf("CONSTRAINTS.md", [line]))
    )
    expect(found.map(({ rule }) => rule)).toEqual(["rule-added"])
    const { blocking } = applyApprovals(found, [], "2026-12-25", "DN-52")
    expect(blocking).toEqual([])
  })

  test("a tighter number alone in a rule, or other spaces, still pass", () => {
    const tighter = row("fail at 900 changed lines")
    expect(rules(diffOf("CONSTRAINTS.md", [tighter], [was]))).toEqual([])
    const spaced = was.replaceAll("| ", "|  ")
    expect(rules(diffOf("CONSTRAINTS.md", [spaced], [was]))).toEqual([])
  })

  test("a looser number is told as that, whatever the words do", () => {
    const now = row("fail at 2000 changed lines, more or less")
    expect(rules(diffOf("CONSTRAINTS.md", [now], [was]))).toEqual([
      "threshold-loosened",
    ])
  })

  test("the lines between the rules count, empty ones don't", () => {
    const line = "  assertion removed from a test that stays."
    expect(rules(diffOf("CONSTRAINTS.md", ["", "|---|"], [line]))).toEqual([
      "rule-reworded",
    ])
    expect(rules(diffOf("CONSTRAINTS.md", ["  Except on Fridays."]))).toEqual([
      "rule-reworded",
    ])
    expect(rules(diffOf("docs/notes.md", ["Except on Fridays."]))).toEqual([])
  })

  test("words in Measured only are free", () => {
    const doc = ["# C", "## Measured only", "Values of today."].join("\n")
    const diff = [
      "diff --git a/CONSTRAINTS.md b/CONSTRAINTS.md",
      "--- a/CONSTRAINTS.md",
      "+++ b/CONSTRAINTS.md",
      "@@ -3,1 +3,1 @@",
      "-Values of yesterday.",
      "+Values of today.",
    ].join("\n")
    const before = doc.replace("today", "yesterday")
    expect(
      findFloorViolations(parseDiff(diff), { before, after: doc })
    ).toEqual([])
  })
})
