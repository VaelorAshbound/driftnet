import { describe, expect, test } from "vite-plus/test"
import { appRoleSql, ident } from "./db-roles.ts"

const sql = appRoleSql({
  database: "driftnet",
  owner: "driftnet_owner",
})
const joined = sql.join("\n")

describe("appRoleSql: the limited role the app connects as", () => {
  test("logs in, with every elevated attribute spelled out as off", () => {
    expect(sql[0]).toBe(
      'CREATE ROLE "app" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS'
    )
  })

  test("carries no password: Neon's API sets it, so no SQL text holds one", () => {
    expect(joined).not.toMatch(/PASSWORD/i)
  })

  test("no one but the app (and the owner) connects or makes temp tables", () => {
    expect(sql).toContain('REVOKE ALL ON DATABASE "driftnet" FROM PUBLIC')
    expect(sql).toContain('GRANT CONNECT ON DATABASE "driftnet" TO "app"')
  })

  test("uses the public schema but can't create anything in it", () => {
    expect(sql).toContain("REVOKE CREATE ON SCHEMA public FROM PUBLIC")
    expect(sql).toContain('GRANT USAGE ON SCHEMA public TO "app"')
    expect(joined).not.toMatch(/GRANT (ALL|CREATE)/)
  })

  test("reads and writes rows of tables the owner creates, nothing more", () => {
    expect(sql).toContain(
      'ALTER DEFAULT PRIVILEGES FOR ROLE "driftnet_owner" IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO "app"'
    )
    expect(sql).toContain(
      'ALTER DEFAULT PRIVILEGES FOR ROLE "driftnet_owner" IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO "app"'
    )
    expect(joined).not.toMatch(/TRUNCATE|REFERENCES|TRIGGER/)
  })
})

describe("ident: names go into SQL only when they are plain", () => {
  test("quotes a lowercase name", () => {
    expect(ident("driftnet_owner")).toBe('"driftnet_owner"')
  })

  test.each(['a"b', "Upper", "1st", "", "a b", "a;drop"])(
    "refuses %j",
    (name) => {
      expect(() => ident(name)).toThrow("not a plain SQL name")
    }
  )
})
