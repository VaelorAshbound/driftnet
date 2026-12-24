import { randomInt } from "node:crypto"
import { eq } from "drizzle-orm"
import { drizzle } from "drizzle-orm/node-postgres"
import pg from "pg"
import { afterAll, expect, test } from "vite-plus/test"
import { vi } from "vite-plus/test"
import { TEST_SECRET_KEY, TOKEN_HEADER } from "#/lib/turnstile.ts"
import { handleAuth } from "#/modules/foundation"
import { rateLimits } from "#/modules/foundation/schema.ts"
import { captureLogs } from "#test/support/logs.ts"

// What only a real Postgres with many connections shows: guesses sent at the
// same moment are counted one by one. As the app role (setup.ts), so sign-in
// also has the rights it needs up to here. The rest is in
// test/sign-in.test.ts: it needs an owner, which this role can't make.
const pool = new pg.Pool({
  connectionString: process.env.TEST_DATABASE_URL,
  max: 6,
  connectionTimeoutMillis: 8_000,
})
const db = drizzle(pool)

const PATH = "/sign-in/email"
// From the addresses for documentation (RFC 5737): nobody's.
const address = `192.0.2.${randomInt(256)}`
const key = `${address}|${PATH}`

afterAll(async () => {
  await db.delete(rateLimits).where(eq(rateLimits.key, key))
  await pool.end()
})

test(
  "of twelve guesses at once, five are heard",
  { timeout: 30_000 },
  async () => {
    captureLogs()
    // Turnstile's yes; it isn't what is tested here.
    vi.stubGlobal("fetch", async () => Response.json({ success: true }))
    const origin = "https://app.example.com"
    const guess = () =>
      handleAuth(
        {
          db,
          secret: "a secret for tests only, 0123456789",
          turnstileSecret: TEST_SECRET_KEY,
        },
        new Request(`${origin}/api/auth${PATH}`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            origin,
            "cf-connecting-ip": address,
            [TOKEN_HEADER]: "a token",
          },
          body: JSON.stringify({
            email: "stranger@example.com",
            password: "wrong horse battery",
          }),
        })
      )
    const answers = await Promise.all(Array.from({ length: 12 }, guess))
    const heard = answers.filter((answer) => answer.status === 401)
    const refused = answers.filter((answer) => answer.status === 429)
    expect([heard.length, refused.length]).toEqual([5, 7])
    const rows = await db
      .select()
      .from(rateLimits)
      .where(eq(rateLimits.key, key))
    expect(rows).toMatchObject([{ count: 5 }])
  }
)
