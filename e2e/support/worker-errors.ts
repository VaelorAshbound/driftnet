import type { FullResult, Reporter } from "@playwright/test/reporter"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { stripVTControlCharacters } from "node:util"

const LAST = 20

/** The log lines (a block each, server-log.ts) about something that failed,
 *  and the answers with a 5xx. */
export const errorsIn = (log: string): string[] =>
  stripVTControlCharacters(log)
    .split(/\n(?=[{A-Z])/)
    .filter(
      (block) =>
        /^\{[^]*level: '(error|warn)'/.test(block) ||
        /^[A-Z]+ \S+ 5\d\d /.test(block)
    )
    .slice(-LAST)

export const lastOf = (log: string): string[] =>
  stripVTControlCharacters(log).trimEnd().split("\n").slice(-LAST)

/** After a run that failed: what the Worker said. A browser only knows "500".
 *  It is all made-up data. */
export default class WorkerErrors implements Reporter {
  onEnd({ status }: FullResult) {
    if (status === "passed" || !existsSync(".e2e")) return
    const logs = readdirSync(".e2e", { recursive: true, encoding: "utf8" })
    for (const name of logs.filter((file) => file.endsWith("server.log"))) {
      const log = readFileSync(`.e2e/${name}`, "utf8")
      const errors = errorsIn(log)
      console.log(`\n.e2e/${name}: ${errors.length} errors and warnings`)
      // None: it may have died before it could say so.
      console.log((errors.length > 0 ? errors : lastOf(log)).join("\n"))
    }
  }
  printsToStdio() {
    return false
  }
}
