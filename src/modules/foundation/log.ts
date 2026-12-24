// The one structured logger (SPEC-foundation §7, DN-20). Each line is a plain
// object written to the console; Workers Observability indexes its fields.
// Event names are `module.thing.outcome`; the module is the first part.
// Context (requestId, runId, entryPoint, cfRay) comes from the request or job
// run through AsyncLocalStorage, so callers never pass it by hand.
import { AsyncLocalStorage } from "node:async_hooks"
import { redactError, redactText } from "#/lib/redact.ts"

export type EventName = `${string}.${string}.${string}`
export type LogLevel = "debug" | "info" | "warn" | "error"
export type EntryPoint = "http" | "server-fn" | "cron" | "queue" | "client"

export type LogContext = {
  requestId?: string
  cfRay?: string
  runId?: string
  entryPoint?: EntryPoint
}

const EVENT = /^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*){2,}$/
const MAX_DEPTH = 3
const MAX_ITEMS = 20
const WRITTEN = Symbol.for("driftnet.log.written")

/** Our own lines, and the errors in them with the request that logged each:
 *  console-guard.ts keeps a library from saying them again. For the whole
 *  Worker: the jobs' bundle has a copy of this file, but the same console. */
type Written = {
  ownLines: WeakSet<object>
  loggedErrors: WeakMap<Error, string | undefined>
}
const everyBundle = globalThis as { [WRITTEN]?: Written }
const { ownLines, loggedErrors } = (everyBundle[WRITTEN] ??= {
  ownLines: new WeakSet(),
  loggedErrors: new WeakMap(),
})

const storage = new AsyncLocalStorage<LogContext>()
let debugOn = false

/** Runs fn with context added to every log line written inside it. */
export function withLogContext<T>(context: LogContext, fn: () => T): T {
  const defined = Object.entries(context).filter(([, v]) => v !== undefined)
  return storage.run(
    { ...storage.getStore(), ...Object.fromEntries(defined) },
    fn
  )
}

export function currentLogContext(): LogContext {
  return { ...storage.getStore() }
}

/** Debug lines are off unless turned on (tests do; no env switch yet). */
export function setLogDebug(on: boolean): void {
  debugOn = on
}

// Field names whose values are never logged, whatever they hold. Matched on
// the end of the name, so `resendApiKey` and `csrf_token` count and
// `maxTokens` doesn't.
const SECRET_NAMES = [
  "password",
  "passwd",
  "secret",
  "token",
  "authorization",
  "cookie",
  "apikey",
  "credential",
  "credentials",
  "sessionid",
]
const isSecretName = (key: string) => {
  const flat = key.replace(/[-_]/g, "").toLowerCase()
  return SECRET_NAMES.some((name) => flat.endsWith(name))
}

const UNREADABLE = "[unreadable]"

/** Reads one field; a throwing getter must not take the log line with it. */
function read(value: object, key: string): unknown {
  try {
    return (value as Record<string, unknown>)[key]
  } catch {
    return UNREADABLE
  }
}

function cleanObject(value: object, depth: number): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const key of Object.keys(value).slice(0, MAX_ITEMS)) {
    out[redactText(key, 100)] = isSecretName(key)
      ? "[secret]"
      : clean(read(value, key), depth + 1)
  }
  return out
}

function clean(value: unknown, depth: number): unknown {
  if (typeof value === "string") return redactText(value)
  if (value instanceof Error) return redactError(value)
  if (value === null || typeof value !== "object") return value
  if (value instanceof Date) return value.toISOString()
  if (depth >= MAX_DEPTH) return "[nested]"
  try {
    if (Array.isArray(value)) {
      return value.slice(0, MAX_ITEMS).map((v) => clean(v, depth + 1))
    }
    return cleanObject(value, depth)
  } catch {
    // A Proxy or exotic object that refuses to list its keys.
    return UNREADABLE
  }
}

function write(
  level: LogLevel,
  event: EventName,
  fields: Record<string, unknown>
): void {
  if (level === "debug" && !debugOn) return
  if (!EVENT.test(event)) {
    write("warn", "foundation.log.invalid-event", {
      given: event.slice(0, 80),
    })
    return
  }
  // Anything can be thrown, an object full of data too: never its fields.
  const { error, ...rest } = fields
  const line = {
    ...cleanObject(rest, 0),
    ...(error === undefined ? {} : { error: redactError(error) }),
    ...storage.getStore(),
    level,
    event,
    module: event.slice(0, event.indexOf(".")),
  }
  ownLines.add(line)
  if (error instanceof Error)
    loggedErrors.set(error, storage.getStore()?.requestId)
  // Looked up at call time, so a test spy on console sees every line.
  console[level](line)
}

export const isOwnLine = (value: unknown): boolean =>
  typeof value === "object" && value !== null && ownLines.has(value)

/** Whether this request has logged that very error. */
export const alreadyLogged = (error: Error): boolean =>
  loggedErrors.has(error) &&
  loggedErrors.get(error) === storage.getStore()?.requestId

const at =
  (level: LogLevel) =>
  (event: EventName, fields: Record<string, unknown> = {}) =>
    write(level, event, fields)

export const log = {
  debug: at("debug"),
  info: at("info"),
  warn: at("warn"),
  error: at("error"),
}
