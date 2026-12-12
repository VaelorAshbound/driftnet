import { describe, expect, test, vi } from "vite-plus/test"
import { captureLogs } from "#test/support/logs.ts"
import { DbQueryError, SLOW_QUERY_MS, timedQuery } from "./db.ts"

// Drizzle wraps the driver's error: its own message carries the SQL and the
// params, the driver's error (with the SQLSTATE code) is the cause.
// Like pg's: `.name` is the protocol message type, the class says more.
class DatabaseError extends Error {
  override name = "error"
  constructor(
    message: string,
    readonly code: string
  ) {
    super(message)
  }
}

function drizzleError(code: string): Error {
  const driver = new DatabaseError("permission denied for schema public", code)
  return new Error(
    "Failed query: insert into leads (email) values ($1)\nparams: jane@example.com",
    { cause: driver }
  )
}

function clockAt(...times: number[]) {
  const now = vi.spyOn(performance, "now")
  for (const t of times) now.mockReturnValueOnce(t)
  return now
}

describe("timedQuery", () => {
  test("returns the result and logs nothing for a fast query", async () => {
    const logs = captureLogs()
    clockAt(0, 20)
    await expect(timedQuery("leads.list", async () => [1])).resolves.toEqual([
      1,
    ])
    expect(logs.lines).toEqual([])
  })

  test(`a query taking ${SLOW_QUERY_MS} ms or more logs foundation.db.slow`, async () => {
    const logs = captureLogs()
    clockAt(0, SLOW_QUERY_MS)
    await timedQuery("leads.list", async () => [])
    logs.expectLogged("foundation.db.slow", {
      level: "warn",
      query: "leads.list",
      durationMs: SLOW_QUERY_MS,
    })
  })

  test("a failure logs foundation.db.failed with the Postgres code, never the SQL or params", async () => {
    const logs = captureLogs()
    clockAt(0, 30)
    const failing = timedQuery("leads.insert", () =>
      Promise.reject(drizzleError("42501"))
    )
    await expect(failing).rejects.toThrow(DbQueryError)
    const line = logs.expectLogged("foundation.db.failed", {
      level: "warn",
      query: "leads.insert",
      code: "42501",
      errorName: "DatabaseError",
      durationMs: 30,
    })
    expect(JSON.stringify(line)).not.toMatch(/jane|params|insert into/)
  })

  test("the error it throws keeps the code and the cause, and its message has no params", async () => {
    captureLogs()
    const original = drizzleError("23505")
    const error = await timedQuery("leads.insert", () =>
      Promise.reject(original)
    ).catch((e: unknown) => e)
    expect(error).toBeInstanceOf(DbQueryError)
    expect(error).toMatchObject({
      name: "DbQueryError",
      query: "leads.insert",
      code: "23505",
      message: "query leads.insert failed (23505)",
      cause: original,
    })
  })

  test("a network failure keeps the driver's code", async () => {
    const logs = captureLogs()
    const refused = Object.assign(new Error("connect ECONNREFUSED"), {
      code: "ECONNREFUSED",
    })
    await expect(
      timedQuery("health.ping", () => Promise.reject(refused))
    ).rejects.toMatchObject({ code: "ECONNREFUSED" })
    logs.expectLogged("foundation.db.failed", { code: "ECONNREFUSED" })
  })

  test("an error without a code is logged as unknown", async () => {
    const logs = captureLogs()
    const error = await timedQuery("health.ping", () =>
      Promise.reject(new Error("socket hang up"))
    ).catch((e: unknown) => e)
    expect(error).toMatchObject({
      code: undefined,
      message: "query health.ping failed",
    })
    logs.expectLogged("foundation.db.failed", {
      code: "unknown",
      errorName: "Error",
    })
  })

  test("a thrown non-error and an odd class name stay plain labels", async () => {
    const logs = captureLogs()
    await timedQuery("health.ping", () => Promise.reject("boom")).catch(
      () => undefined
    )
    const odd = Object.assign(new Error("x"), { name: "jane@example.com" })
    await timedQuery("health.ping", () => Promise.reject(odd)).catch(
      () => undefined
    )
    expect(logs.lines.map((l) => l.errorName)).toEqual(["NonError", "Error"])
  })

  test("a code that is not a plain code is not trusted", async () => {
    const logs = captureLogs()
    const odd = Object.assign(new Error("x"), { code: "jane@example.com" })
    await timedQuery("health.ping", () => Promise.reject(odd)).catch(
      () => undefined
    )
    logs.expectLogged("foundation.db.failed", { code: "unknown" })
  })

  test("the query name must be a plain label, so SQL never becomes one", async () => {
    await expect(
      timedQuery("select * from leads", async () => 1)
    ).rejects.toThrow("query name must be a plain label")
  })
})
