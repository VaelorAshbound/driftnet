import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { describe, expect, test } from "vite-plus/test"
import { otherPages, reportsIn } from "./lighthouse-scored.ts"

// DN-17: from here on a page may send a visitor to sign in, and Lighthouse
// follows. Then its scores are the sign-in page's.
const TODAY = "http://localhost:4320/"
const SIGN_IN = "http://localhost:4320/sign-in"
const report = (requestedUrl: string, finalDisplayedUrl = requestedUrl) => ({
  requestedUrl,
  finalDisplayedUrl,
})

describe("otherPages", () => {
  test("nothing to say when each page was scored itself", () => {
    expect(otherPages([report(TODAY), report(SIGN_IN)])).toEqual([])
  })

  test("a page that sent Lighthouse elsewhere is named, once", () => {
    const moved = report(TODAY, `${SIGN_IN}?next=%2F`)
    expect(otherPages([moved, moved, report(SIGN_IN)])).toEqual([
      `${TODAY} sent Lighthouse to ${SIGN_IN}?next=%2F: that page has the scores`,
    ])
  })

  test("no reports at all is a problem too", () => {
    expect(otherPages([])).toEqual(["Lighthouse left no reports"])
  })
})

test("reads the reports Lighthouse CI leaves, and nothing else", () => {
  const dir = mkdtempSync(join(tmpdir(), "driftnet-"))
  writeFileSync(join(dir, "lhr-1.json"), JSON.stringify(report(TODAY)))
  writeFileSync(join(dir, "lhr-1.html"), "<html>")
  writeFileSync(join(dir, "assertion-results.json"), "[]")
  expect(reportsIn(dir)).toEqual([report(TODAY)])
})
