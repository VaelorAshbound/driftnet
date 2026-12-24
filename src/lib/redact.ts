// The one redactor for logs and stored job errors (SPEC-foundation §7):
// drop query strings, URL fragments, tokens, emails, IBANs and phone numbers,
// then cut to length. Error text is kept only up to its first quote, and
// Drizzle's "params:" tail never survives. Pure: no I/O, safe in the Worker,
// the browser and tests.

export const MAX_LOG_TEXT = 2000
const CUT_MARK = "…[cut]"

// Room past the limit so a value at the cut is redacted whole, not halved.
const REDACT_MARGIN = 256

const QUERY = /(https?:\/\/[^\s?#"'<>]+|\/[^\s?#"'<>]*)\?[^\s#"'<>]+/g
const FRAGMENT = /(https?:\/\/[^\s#"'<>]+|\/[^\s#"'<>]*)#[^\s"'<>]+/g
const BEARER = /\bBearer\s+[\w.~+/=-]+/gi
const BASIC = /\bBasic\s+[A-Za-z0-9+/]{8,}={0,2}/g
const JWT = /\beyJ[\w-]+\.[\w-]+\.[\w-]+/g
const PREFIXED =
  /\b(?:(?:sk|pk|rk)[-_][\w-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|re_\w{16,}|whsec_[\w+/=]{16,}|xox[abpr]-[\w-]{10,})/g
const LONG_RUN = /[\w-]{32,}/g
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const EMAIL = /[\w.%+-]+(?:@|%40)[A-Za-z0-9.-]+\.[A-Za-z]{2,}/gi
const IBAN = /\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){2,7}(?: ?[A-Z0-9]{1,4})?\b/g
// "+44 7700 900123", "(555) 010-0199", "555 010 0199", "+447700900123".
// Dates, times, IPs, versions and ids have too few digits or other
// separators; the digit count is checked in maskPhone.
const PHONE =
  /(?<![\w+-])(?:\+\d{9,15}|(?:\+\d{1,3}[ -]?)?(?:\(\d{2,4}\)[ -]?)?\d{2,4}(?:[ -]\d{2,6}){1,4})(?![\w-])/g
// "postgres://user:password@host": before the at sign.
const USERINFO = /:\/\/[^\s/?#"'<>]+@/g
// "password=…", "api_key: …", `"clientSecret":"…"`: what comes after such a
// name: a list or an object, a quoted text, or up to a space or a stop, with
// what the patterns above left in it. "Unexpected token: x"
// is a parser's. A header's value runs to the end of its line.
const NAMED =
  /((?:password|passwd|pwd|passphrase|secret|(?<!unexpected )token|api[-_ ]?key|credentials?|session[-_]?id)(?:_?(?:hash|value|key))?)([\\"']*\s*(?:=>|[:=])\s*)(?:\[(?![a-z]+\])[^\]]*\]?|\{[^}]*\}?|(?:\\"[^"]*"?|"(?:\\.|[^"\\])*"?|'[^']*'?)[^\s,;&"'}\])]*|(?:\[[a-z]+\]|[^\s,;&"'}\])])+)/gi
const HEADER = /(authorization|cookie)(["']?\s*[:=]\s*)[^\n]+/gi

function cut(text: string, max: number): string {
  return text.length > max ? text.slice(0, max) + CUT_MARK : text
}

/** A long mixed run of letters and digits is a secret until shown otherwise. */
function maskLongRun(run: string): string {
  if (UUID.test(run)) return run
  return /\d/.test(run) && /[A-Za-z]/.test(run) ? "[token]" : run
}

function maskPhone(match: string): string {
  const digits = match.replace(/\D/g, "").length
  return digits >= 9 && digits <= 15 ? "[phone]" : match
}

export function redactText(input: string, max = MAX_LOG_TEXT): string {
  // Postgres takes no text with a NUL in it, and scraped pages have them.
  const redacted = cut(input.replaceAll("\0", ""), max + REDACT_MARGIN)
    .replace(USERINFO, "://[secret]@")
    .replace(QUERY, "$1?[query]")
    .replace(FRAGMENT, "$1#[fragment]")
    .replace(BEARER, "[token]")
    .replace(BASIC, "[token]")
    .replace(JWT, "[token]")
    .replace(PREFIXED, "[token]")
    .replace(LONG_RUN, maskLongRun)
    .replace(EMAIL, "[email]")
    .replace(IBAN, "[iban]")
    .replace(PHONE, maskPhone)
    .replace(HEADER, "$1$2[secret]")
    .replace(NAMED, "$1$2[secret]")
  return cut(redacted.replace(/…\[cut\]$/, ""), max)
}

export type RedactedError = {
  name: string
  message: string
  code?: string
  stack?: string
  cause?: RedactedError
}

const MAX_FRAMES = 5
const MAX_CAUSES = 3

/**
 * Error text up to its first quote, redacted: quoted parts are where values
 * land ('Unexpected token "Jane Smith, +44…"'), and Drizzle's params tail
 * goes too.
 */
export function redactMessage(text: string): string {
  const withoutParams = text.split(/\nparams:/)[0] ?? ""
  const beforeQuote = withoutParams.split(/["'`]/)[0] ?? ""
  return redactText(beforeQuote.trim())
}

// V8 ("at f (file:1:2)") and Firefox/Safari ("f@file:1:2") frames.
const FRAME = /^(at .+|[^\s@]*@\S+:\d+:\d+)$/

/** At most 5 stack frames, each redacted; the message lines are dropped. */
export function redactStack(stack: string): string | undefined {
  const frames = stack
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => FRAME.test(line))
    .slice(0, MAX_FRAMES)
    .map((line) => redactText(line, 300))
  return frames.length > 0 ? frames.join("\n") : undefined
}

const UNREADABLE = "[unreadable]"

/** Anything can be thrown and be a cause: reading it must not throw too. */
function read(from: object, field: string): unknown {
  try {
    return (from as Record<string, unknown>)[field]
  } catch {
    return UNREADABLE
  }
}

function asText(value: unknown): string {
  try {
    return String(value)
  } catch {
    return UNREADABLE
  }
}

/** Drizzle's message is its SQL, whose text can hold values. What went wrong
 *  is its cause's to say. */
const isDrizzles = (error: Error) =>
  typeof read(error, "query") === "string" &&
  Array.isArray(read(error, "params"))

/** What it says and what caused it, and that one's cause, three at most.
 *  `causes`: how many more. No field that can't be read makes it throw. */
export function redactError(
  error: unknown,
  causes = MAX_CAUSES
): RedactedError {
  if (!(error instanceof Error)) {
    return { name: "NonError", message: redactMessage(asText(error)) }
  }
  const out: RedactedError = {
    name: redactText(asText(read(error, "name")), 60),
    message: isDrizzles(error)
      ? "Failed query"
      : redactMessage(asText(read(error, "message"))),
  }
  const code = read(error, "code")
  if (typeof code === "string" && /^[A-Z0-9_]{1,20}$/.test(code))
    out.code = code
  // The outer one's frames lead to our code; its causes' are libraries'.
  const stack =
    causes === MAX_CAUSES && redactStack(asText(read(error, "stack")))
  if (stack) out.stack = stack
  const cause = read(error, "cause")
  if (causes > 0 && cause !== undefined)
    out.cause = redactError(cause, causes - 1)
  return out
}
