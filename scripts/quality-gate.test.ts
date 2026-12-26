import { describe, expect, test } from "vite-plus/test"
import { gateOsv, gateSemgrep } from "./quality-gate.ts"

const semgrep = (severities: string[], errors: unknown[] = []) => ({
  results: severities.map((severity, i) => ({
    check_id: `rule-${i}`,
    path: "src/a.ts",
    extra: { severity },
  })),
  errors,
  paths: { scanned: ["src/a.ts"] },
})

const osv = (scores: (string | undefined)[]) => ({
  results: [
    {
      packages: [
        {
          package: { name: "pkg", version: "1.0.0" },
          groups: scores.map((max_severity, i) => ({
            ids: [`GHSA-${i}`],
            max_severity,
          })),
        },
      ],
    },
  ],
})

describe("quality gate", () => {
  test("Semgrep: high and legacy ERROR block, medium passes", () => {
    expect(gateSemgrep(semgrep(["WARNING", "MEDIUM"])).blocking).toEqual([])
    expect(gateSemgrep(semgrep(["ERROR", "HIGH"])).blocking).toHaveLength(2)
  })

  test("Semgrep: a scan with errors or no files is unusable, never clean", () => {
    expect(() => gateSemgrep(semgrep([], ["boom"]))).toThrow("incomplete")
    expect(() =>
      gateSemgrep({ results: [], errors: [], paths: { scanned: [] } })
    ).toThrow("scanned no files")
    expect(() => gateSemgrep(semgrep(["WEIRD"]))).toThrow("unknown severity")
  })

  test("Semgrep: a folder that gave no file is unusable, never clean", () => {
    const report = {
      ...semgrep([]),
      paths: { scanned: ["src/a.ts", "scripts/b.ts", "tests/c.ts"] },
    }
    expect(gateSemgrep(report, ["src", "scripts"]).blocking).toEqual([])
    expect(() => gateSemgrep(report, ["src", "test"])).toThrow(
      "scanned no files in test"
    )
  })

  test("osv: CVSS 7.0 and above block, 5.3 passes, unscored blocks", () => {
    expect(gateOsv(osv(["5.3", "6.9"])).blocking).toEqual([])
    expect(gateOsv(osv(["7.0"])).blocking).toEqual(["CVSS 7 GHSA-0 pkg@1.0.0"])
    expect(gateOsv(osv([undefined])).blocking).toEqual([
      "unscored GHSA-0 pkg@1.0.0",
    ])
  })

  test("osv: a report without results is unusable", () => {
    expect(() => gateOsv({})).toThrow("no results")
  })
})
