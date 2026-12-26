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

  test("Semgrep: a code file it didn't read makes the scan unusable, by name", () => {
    const report = {
      ...semgrep([]),
      paths: { scanned: ["src/a.ts", "scripts/b.ts", "tests/c.ts"] },
    }
    expect(gateSemgrep(report, ["src/a.ts", "scripts/b.ts"]).blocking).toEqual(
      []
    )
    expect(() =>
      gateSemgrep(report, ["src/a.ts", "src/new/d.ts", "test/c.ts"])
    ).toThrow("Semgrep didn't read 2 files: src/new/d.ts, test/c.ts")
    expect(() => gateSemgrep(report, [])).toThrow("no list of files")
  })

  test("Semgrep: many it didn't read are counted, and the first ones named", () => {
    const files = Array.from({ length: 300 }, (_, i) => `src/${i}.ts`)
    expect(() => gateSemgrep(semgrep([]), files)).toThrow(
      "Semgrep didn't read 300 files: src/0.ts, src/1.ts, src/2.ts, src/3.ts, src/4.ts and more"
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
