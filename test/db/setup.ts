// Vitest globalSetup for pnpm test:db (DN-5). Wakes the dev branch's
// compute (Neon scales it to zero) so the first test doesn't pay for the
// cold start, and refuses to run unless the URL logs in as the app role:
// the probes would succeed, and stay, as any role that may create things.
// Prints nothing about the URL.
import pg from "pg"

export default async function setup(): Promise<void> {
  const url = process.env.TEST_DATABASE_URL
  if (!url) {
    throw new Error(
      "test:db needs TEST_DATABASE_URL or DATABASE_URL in .env (the shell's DATABASE_URL is ignored)"
    )
  }
  let lastCode = "unknown"
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const client = new pg.Client({
      connectionString: url,
      connectionTimeoutMillis: 8_000,
    })
    try {
      await client.connect()
      const { rows } = await client.query<{ role: string }>(
        "select current_user as role"
      )
      if (rows[0]?.role !== "app") {
        throw new Error("test:db runs only as the app role")
      }
      return
    } catch (error) {
      if (error instanceof Error && error.message.startsWith("test:db")) {
        throw error
      }
      const code = (error as { code?: unknown }).code
      lastCode = typeof code === "string" ? code : "unknown"
    } finally {
      await client.end().catch(() => undefined)
    }
  }
  throw new Error(`test:db could not reach the database (code ${lastCode})`)
}
