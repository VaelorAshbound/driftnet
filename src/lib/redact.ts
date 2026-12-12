// The one redactor for logs and stored job errors (SPEC-foundation §7):
// cut length first, then drop query strings, tokens and emails. Error text is
// kept only up to its first quote, and Drizzle's "params:" tail never
// survives. Pure: no I/O, safe in the Worker, the browser and tests.

export const MAX_LOG_TEXT = 2000
const CUT_MARK = "…[cut]"

const QUERY = /(https?:\/\/[^\s?#"'<>]+|\/[^\s?#"'<>]*)\?[^\s#"'<>]+/g
const BEARER = /\bBearer\s+[\w.~+/=-]+/gi
const JWT = /\beyJ[\w-]+\.[\w-]+\.[\w-]+/g
const PREFIXED =
  /\b(?:(?:sk|pk|rk)[-_][\w-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|re_\w{16,}|whsec_[\w+/=]{16,}|xox[abpr]-[\w-]{10,})/g
const LONG_RUN = /[\w-]{32,}/g
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const EMAIL = /[\w.%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g

function cut(text: string, max: number): string {
  return text.length > max ? text.slice(0, max) + CUT_MARK : text
}

/** A long mixed run of letters and digits is a secret until shown otherwise. */
function maskLongRun(run: string): string {
  if (UUID.test(run)) return run
  return /\d/.test(run) && /[A-Za-z]/.test(run) ? "[token]" : run
}

export function redactText(input: string, max = MAX_LOG_TEXT): string {
  return cut(input, max)
    .replace(QUERY, "$1?[query]")
    .replace(BEARER, "[token]")
    .replace(JWT, "[token]")
    .replace(PREFIXED, "[token]")
    .replace(LONG_RUN, maskLongRun)
    .replace(EMAIL, "[email]")
}

export type RedactedError = {
  name: string
  message: string
  code?: string
  stack?: string
}

const MAX_FRAMES = 5

function messageOf(text: string): string {
  const withoutParams = text.split(/\nparams:/)[0] ?? ""
  const beforeQuote = withoutParams.split(/["'`]/)[0] ?? ""
  return redactText(beforeQuote.trim())
}

export function redactError(error: unknown): RedactedError {
  if (!(error instanceof Error)) {
    return { name: "NonError", message: messageOf(String(error)) }
  }
  const out: RedactedError = {
    name: error.name,
    message: messageOf(error.message),
  }
  const code = (error as { code?: unknown }).code
  if (typeof code === "string" && /^[A-Z0-9_]{1,20}$/.test(code))
    out.code = code
  const frames = (error.stack ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.startsWith("at "))
    .slice(0, MAX_FRAMES)
    .map((line) => redactText(line, 300))
  if (frames.length > 0) out.stack = frames.join("\n")
  return out
}
