import { drizzle } from "drizzle-orm/node-postgres"
import pg from "pg"
import { afterAll, expect, test } from "vite-plus/test"
import { withNewPassword } from "#/modules/foundation/auth/password.ts"
import { oneAtATime } from "#/modules/foundation/auth/second-step.ts"

// The lock itself, where it is real: two connections to one Postgres, as the
// app role. What it is for is tested in test/second-step.test.ts, on a
// Postgres with one connection, where nothing ever runs at the same time.
const pool = new pg.Pool({
  connectionString: process.env.TEST_DATABASE_URL,
  max: 3,
  connectionTimeoutMillis: 8_000,
})
const db = drizzle(pool)
afterAll(() => pool.end())

test(
  "while one try is looked at, another is refused; then it is free again",
  { timeout: 30_000 },
  async () => {
    let finish = () => {}
    const busy = new Promise<void>((resolve) => (finish = resolve))
    let begin = () => {}
    const begun = new Promise<void>((resolve) => (begin = resolve))

    const first = oneAtATime(db, async () => {
      begin()
      await busy
      return "first"
    })
    await begun
    // Refused at once: the first one is still at it.
    expect(await oneAtATime(db, async () => "second")).toBeUndefined()
    finish()
    expect(await first).toBe("first")
    expect(await oneAtATime(db, async () => "third")).toBe("third")
  }
)

test("nor is a new password saved meanwhile", { timeout: 30_000 }, async () => {
  const never = async () => {
    throw new Error("it wasn't its turn")
  }
  const refused = await oneAtATime(db, () => withNewPassword(db, never, never))
  expect(refused?.status).toBe(429)
})

test("a try that fails gives its turn back", { timeout: 30_000 }, async () => {
  await expect(
    oneAtATime(db, async () => {
      throw new Error("on purpose")
    })
  ).rejects.toThrow("on purpose")
  expect(await oneAtATime(db, async () => "next")).toBe("next")
})
