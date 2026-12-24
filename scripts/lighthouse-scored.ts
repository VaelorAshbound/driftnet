// Runs after Lighthouse (package.json "lighthouse"): the pages it scored are
// the ones it was asked for. It follows redirects without a word, so a home
// page that asks a visitor to sign in would pass on the sign-in page's
// scores. (Before it runs: lighthouse-preflight.ts.)
// Exit 0: the right pages. 1: a problem, printed.
import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"

type Report = { requestedUrl: string; finalDisplayedUrl: string }

/** What Lighthouse CI left in `dir`: one file for each run. */
export const reportsIn = (dir: string) =>
  readdirSync(dir)
    .filter((name) => /^lhr-.*\.json$/.test(name))
    .map((name) => JSON.parse(readFileSync(join(dir, name), "utf8")) as Report)

/** The problems to print. */
export function otherPages(reports: Report[]): string[] {
  if (reports.length === 0) return ["Lighthouse left no reports"]
  const moved = reports.filter((r) => r.finalDisplayedUrl !== r.requestedUrl)
  return [
    ...new Set(
      moved.map(
        ({ requestedUrl, finalDisplayedUrl }) =>
          `${requestedUrl} sent Lighthouse to ${finalDisplayedUrl}: ` +
          `that page has the scores`
      )
    ),
  ]
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const problems = otherPages(reportsIn(".lighthouseci"))
  for (const problem of problems) console.error(`lighthouse-scored: ${problem}`)
  process.exitCode = problems.length === 0 ? 0 : 1
}
