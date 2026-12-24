import { beforeAll, expect, test } from "vite-plus/test"
import { freshDatabase } from "#test/support/database.ts"
import type { AuthQueries } from "./adapter.ts"
import { countHourly, giveBack } from "./hourly.ts"

// DN-19: all at once and as the app's role in test/db/hourly.test.ts.
let db: AuthQueries
beforeAll(async () => {
  db = await freshDatabase()
})

test("however many were refused, one given back makes room for one", async () => {
  const ask = async () => (await countHourly(db, "email-change", 2)) === 0
  const answers: boolean[] = []
  for (let nth = 0; nth < 6; nth += 1) answers.push(await ask())
  expect(answers).toEqual([true, true, false, false, false, false])
  await giveBack(db, "email-change", 2)
  expect(await ask()).toBe(true)
  expect(await ask()).toBe(false)
})
