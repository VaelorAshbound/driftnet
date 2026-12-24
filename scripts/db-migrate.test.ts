import { describe, expect, test } from "vite-plus/test"
import { migrationTarget } from "./db-migrate.ts"

const envFile =
  "DATABASE_URL=postgres://app@dev/x\nDATABASE_URL_OWNER=postgres://owner@dev/x\n"

describe("migrationTarget: which database pnpm db:migrate changes", () => {
  test("the dev branch in .env, as the owner", () => {
    expect(migrationTarget({}, envFile)).toEqual({
      url: "postgres://owner@dev/x",
      name: "the dev branch from .env (dev)",
    })
  })

  test("another one only when MIGRATE_DATABASE_URL names it", () => {
    const env = { MIGRATE_DATABASE_URL: "postgres://owner@main/x" }
    expect(migrationTarget(env, envFile)).toEqual({
      url: "postgres://owner@main/x",
      name: "MIGRATE_DATABASE_URL (main)",
    })
  })

  test("says which database by its host, never by its URL", () => {
    const env = { MIGRATE_DATABASE_URL: "owner:pw@main/x" }
    expect(migrationTarget(env, envFile)?.name).toBe(
      "MIGRATE_DATABASE_URL (not a valid URL)"
    )
  })

  test("an empty MIGRATE_DATABASE_URL is never the dev branch instead", () => {
    // What `MIGRATE_DATABASE_URL="$(neon …)"` gives when neon fails.
    const env = { MIGRATE_DATABASE_URL: "" }
    expect(migrationTarget(env, envFile)).toBeUndefined()
  })

  test("a DATABASE_URL_OWNER left in the shell is never used", () => {
    const env = { DATABASE_URL_OWNER: "postgres://owner@main/x" }
    expect(migrationTarget(env, envFile)?.url).toBe("postgres://owner@dev/x")
    expect(migrationTarget(env, "")).toBeUndefined()
  })
})
