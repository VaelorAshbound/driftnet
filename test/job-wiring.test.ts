import { readFileSync } from "node:fs"
import { expect, test } from "vite-plus/test"

// ADR 0011: `vp dev` and `vp preview` read void.config.ts, a deploy the
// queue's own file. Neither can be loaded here, so this reads their text.
const config = readFileSync("void.config.ts", "utf8")
const file = readFileSync("queues/jobs.ts", "utf8")

const numberIn = (text: string, pattern: RegExp) => pattern.exec(text)?.[1]

test.each([
  ["max_batch_size", "maxBatchSize"],
  ["max_retries", "maxRetries"],
  ["max_concurrency", "maxConcurrency"],
  ["retry_delay", "retryDelay"],
])("the queue has one %s, here and deployed", (here, deployed) => {
  const local = numberIn(config, new RegExp(`${here}: (\\d+)`))
  expect(local).toBeDefined()
  expect(local).toBe(
    numberIn(file, new RegExp(`export const ${deployed} = (\\d+)`))
  )
})

test("the queue has the name Void gives it", () => {
  const worker = numberIn(config, /cloudflare: \{\n {4}name: "([\w-]+)"/)
  expect(config.match(/queue: "[\w-]+"/g)).toEqual([
    `queue: "${worker}-jobs"`,
    `queue: "${worker}-jobs"`,
  ])
})

test("the database can sleep: nothing runs more often than once an hour", () => {
  const cron = readFileSync("crons/tick.ts", "utf8")
  expect(cron).toMatch(/export const cron = "\d+ \* \* \* \*"/)
})
