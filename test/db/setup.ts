// Vitest globalSetup for pnpm test:db (DN-5): fails early with a clear
// message when DATABASE_URL is missing, and wakes the dev branch's compute
// (Neon scales it to zero) so the first test doesn't pay for the cold start.
// Prints nothing about the URL.
import pg from "pg"

export default async function setup(): Promise<void> {
  const url = process.env.DATABASE_URL
  if (!url) throw new Error("test:db needs DATABASE_URL (.env or the shell)")
  let lastCode = "unknown"
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const client = new pg.Client({
      connectionString: url,
      connectionTimeoutMillis: 10_000,
    })
    try {
      await client.connect()
      await client.query("select 1")
      return
    } catch (error) {
      const code = (error as { code?: unknown }).code
      lastCode = typeof code === "string" ? code : "unknown"
    } finally {
      await client.end().catch(() => undefined)
    }
  }
  throw new Error(`test:db could not reach the database (code ${lastCode})`)
}
