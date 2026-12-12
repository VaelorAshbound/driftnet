import { describe, expect, test } from "vite-plus/test"
import { appRoleSql, ident, setPasswordSql } from "./db-roles.ts"
import { scramVerifier } from "./scram.ts"

const verifier = scramVerifier("not-used-in-assertions")
const sql = appRoleSql({
  database: "driftnet",
  owner: "driftnet_owner",
  verifier,
})
const joined = sql.join("\n")

describe("appRoleSql: the limited role the app connects as", () => {
  test("logs in, with every elevated attribute spelled out as off", () => {
    expect(sql[0]).toBe(
      `CREATE ROLE "app" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD '${verifier}'`
    )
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

  test("refuses a password that isn't a SCRAM verifier", () => {
    expect(() =>
      appRoleSql({ database: "d", owner: "o", verifier: "plain-text" })
    ).toThrow("SCRAM-SHA-256 verifier")
    expect(() => setPasswordSql("app", "x' OR '1'='1")).toThrow(
      "SCRAM-SHA-256 verifier"
    )
  })
})

describe("setPasswordSql: a new password for one branch", () => {
  test("sets the verifier, not the password", () => {
    expect(setPasswordSql("app", verifier)).toBe(
      `ALTER ROLE "app" PASSWORD '${verifier}'`
    )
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
