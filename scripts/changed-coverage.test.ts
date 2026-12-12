import { describe, expect, test } from "vite-plus/test"
import {
  changedLineCoverage,
  isCoveredSource,
  parseLcov,
  projectCoverage,
  recordedProjectCoverage,
} from "./changed-coverage.ts"

const LCOV = [
  "SF:/repo/src/a.ts",
  "DA:1,1",
  "DA:2,0",
  "DA:3,4",
  "end_of_record",
  "SF:src/b.ts",
  "DA:1,0",
  "end_of_record",
].join("\n")

describe("coverage gate", () => {
  const lcov = parseLcov(LCOV, "/repo")

  test("reads absolute and relative source paths", () => {
    expect([...lcov.keys()]).toEqual(["src/a.ts", "src/b.ts"])
  })

  test("counts only instrumented changed lines", () => {
    const result = changedLineCoverage(lcov, [
      { file: "src/a.ts", line: 1 },
      { file: "src/a.ts", line: 2 },
      { file: "src/a.ts", line: 9 }, // a type or a blank line: not counted
    ])
    expect(result).toEqual({ covered: 1, total: 2, uncovered: ["src/a.ts:2"] })
  })

  test("project coverage is hit lines over instrumented lines", () => {
    expect(projectCoverage(lcov)).toBe(50)
  })

  test("reads the recorded project value from CONSTRAINTS.md", () => {
    expect(
      recordedProjectCoverage(
        "| Project line coverage | 97.4% | must not fall |"
      )
    ).toBe(97.4)
    expect(recordedProjectCoverage("no table here")).toBeNull()
  })

  test.each([
    ["src/a.ts", true],
    ["src/modules/leads/ui/list.tsx", true],
    ["src/routes/index.tsx", false],
    ["src/server.ts", false],
    ["src/a.test.ts", false],
    ["src/routeTree.gen.ts", false],
    ["scripts/x.ts", false],
  ] as const)("%s counts as source: %s", (file, expected) => {
    expect(isCoveredSource(file)).toBe(expected)
  })
})
