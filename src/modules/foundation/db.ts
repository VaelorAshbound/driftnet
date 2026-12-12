// Timed database queries (DN-5): every query a module runs goes through
// timedQuery, which logs a failure with the Postgres error code
// (foundation.db.failed) and a query of SLOW_QUERY_MS or more
// (foundation.db.slow). Never the SQL or its params: Drizzle puts both in
// its error message, and params can hold personal data. That is also why
// the error it throws is a new DbQueryError: the Worker entry logs a thrown
// error's message, so the original only travels as `cause`, which no log
// line reads.
import { log } from "./log.ts"

export const SLOW_QUERY_MS = 500

const LABEL = /^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+$/
// SQLSTATE (42501) or a network code (ECONNREFUSED): never free text.
const CODE = /^[A-Z0-9_]{1,20}$/

export class DbQueryError extends Error {
  override readonly name = "DbQueryError"
  readonly query: string
  readonly code: string | undefined

  constructor(query: string, code: string | undefined, cause: unknown) {
    super(`query ${query} failed${code ? ` (${code})` : ""}`, { cause })
    this.query = query
    this.code = code
  }
}

/** The first plain code on the error or its causes (Drizzle wraps pg's). */
function errorCode(error: unknown): string | undefined {
  let current = error
  for (let depth = 0; depth < 4 && current instanceof Error; depth += 1) {
    const code = (current as { code?: unknown }).code
    if (typeof code === "string" && CODE.test(code)) return code
    current = current.cause
  }
  return undefined
}

/** The class name of the innermost error (pg's, under Drizzle's wrapper). */
function errorName(error: unknown): string {
  let current = error
  for (let depth = 0; depth < 3 && current instanceof Error; depth += 1) {
    if (!(current.cause instanceof Error)) break
    current = current.cause
  }
  // The class, not `.name`: pg sets `.name` to the message type, "error".
  const name = current instanceof Error ? current.constructor.name : "NonError"
  return /^[A-Za-z][A-Za-z0-9_]{0,59}$/.test(name) ? name : "Error"
}

/**
 * Runs one query, named by a static label such as `leads.list`, and logs
 * how it went. Throws DbQueryError (with `.code`) when it fails.
 */
export async function timedQuery<T>(
  query: string,
  run: () => Promise<T>
): Promise<T> {
  if (!LABEL.test(query)) {
    throw new TypeError("query name must be a plain label, like leads.list")
  }
  const started = performance.now()
  let result: T
  try {
    result = await run()
  } catch (error) {
    const code = errorCode(error)
    log.warn("foundation.db.failed", {
      query,
      code: code ?? "unknown",
      errorName: errorName(error),
      durationMs: Math.round(performance.now() - started),
    })
    throw new DbQueryError(query, code, error)
  }
  const durationMs = Math.round(performance.now() - started)
  if (durationMs >= SLOW_QUERY_MS) {
    log.warn("foundation.db.slow", { query, durationMs })
  }
  return result
}
