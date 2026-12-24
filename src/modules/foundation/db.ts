// Timed database queries (DN-5): every query a module runs goes through
// timedQuery, which logs a failure with the Postgres error code
// (foundation.db.failed) and a query of SLOW_QUERY_MS or more
// (foundation.db.slow). Never the SQL or its params: Drizzle puts both in
// its error message, and params can hold personal data. That is also why
// the error it throws is a new DbQueryError: the Worker entry logs a thrown
// error's message. The original travels as its `cause`: a log line gets
// that one's name and code, "Failed query" for Drizzle's and the words of
// pg's below it (redact.ts).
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

/** The error and its causes, outermost first (Drizzle wraps pg's). */
function causeChain(error: unknown): Error[] {
  const chain: Error[] = []
  for (let e = error; e instanceof Error && chain.length < 4; e = e.cause)
    chain.push(e)
  return chain
}

/** The first plain code in the chain. */
function errorCode(chain: Error[]): string | undefined {
  for (const e of chain) {
    const code = (e as { code?: unknown }).code
    if (typeof code === "string" && CODE.test(code)) return code
  }
  return undefined
}

/** The class of the innermost error: pg's `.name` is just "error". */
function errorName(chain: Error[]): string {
  const name = chain.at(-1)?.constructor.name ?? "NonError"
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
  const elapsedMs = () => Math.round(performance.now() - started)
  let result: T
  try {
    result = await run()
  } catch (error) {
    const chain = causeChain(error)
    const code = errorCode(chain)
    log.warn("foundation.db.failed", {
      query,
      code: code ?? "unknown",
      errorName: errorName(chain),
      durationMs: elapsedMs(),
    })
    throw new DbQueryError(query, code, error)
  }
  const durationMs = elapsedMs()
  if (durationMs >= SLOW_QUERY_MS) {
    log.warn("foundation.db.slow", { query, durationMs })
  }
  return result
}
