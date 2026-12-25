import { describe, expect, test } from "vite-plus/test"
import { errorsIn, lastOf } from "../e2e/support/worker-errors.ts"

const failed =
  "{\n  query: 'foundation.x',\n  level: 'error',\n  event: 'a.b.c'\n}"
const fine = "{\n  level: 'info',\n  event: 'a.b.d'\n}"

describe("what a failed end-to-end run prints of the Worker's log", () => {
  test("errors, warnings and 5xx answers, whole and in order", () => {
    const warned = failed.replace("error", "warn")
    const log = [
      "GET / 200 OK (3ms)",
      failed,
      fine,
      "\u001b[1mGET\u001b[22m /api/x 500 Internal Server Error (3ms)",
      warned,
      "GET /assets/a.js 200 OK (1ms)",
    ].join("\n")
    expect(errorsIn(log)).toEqual([
      failed,
      "GET /api/x 500 Internal Server Error (3ms)",
      warned,
    ])
  })

  test("the last twenty lines, when it died without a word", () => {
    const lines = Array.from({ length: 30 }, (_, nth) => `line ${nth}`)
    expect(lastOf(`${lines.join("\n")}\n`)).toEqual(lines.slice(10))
  })
})
