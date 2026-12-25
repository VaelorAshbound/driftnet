import { readFileSync } from "node:fs"
import { stripVTControlCharacters } from "node:util"
import { expect } from "@playwright/test"

// workerd prints a logged object as an inspected block ("{ … }" over several
// lines). Each block is one log line; find the one with this event and id.
function blocks(file: string): string[] {
  // workerd colours inspected values: strip the colour codes.
  const text = stripVTControlCharacters(readFileSync(file, "utf8"))
  return text
    .split(/\n(?=\{)/)
    .map((block) => block.slice(0, block.indexOf("\n}") + 2))
}

export async function expectServerLogged(
  event: string,
  requestId: string,
  contains: string[] = [],
  /** Another one for an app of its own (own-app.ts). */
  file = ".e2e/server.log"
): Promise<string> {
  let found = ""
  await expect
    .poll(
      () => {
        found =
          blocks(file).find(
            (b) =>
              b.includes(`event: '${event}'`) &&
              b.includes(`requestId: '${requestId}'`)
          ) ?? ""
        return found
      },
      { message: `${event} with requestId ${requestId} in .e2e/server.log` }
    )
    .not.toBe("")
  for (const text of contains) expect(found).toContain(text)
  return found
}

/** The first lines of raw errors: what a library prints by itself, outside
 *  our structured lines (console-guard.ts keeps them out). */
export const rawErrors = () =>
  stripVTControlCharacters(readFileSync(".e2e/server.log", "utf8"))
    .split("\n")
    .filter((line) => /^(\S+ )?(Uncaught )?\w*Error\b/.test(line))
