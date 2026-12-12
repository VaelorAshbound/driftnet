// Test helpers for instrumentation criteria (SPEC-foundation §7): every
// production feature asserts its named events with expectLogged(). Every
// assertion also checks that no captured line holds an email, token or query
// string, so a leak fails the feature's own tests.
import { expect, onTestFinished, vi } from "vite-plus/test"
import { redactText } from "#/lib/redact.ts"

export type LogLine = Record<string, unknown> & {
  level: string
  event: string
  module: string
}

const METHODS = ["debug", "info", "log", "warn", "error"] as const

function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === "string") out.push(value)
  else if (Array.isArray(value)) for (const v of value) strings(v, out)
  else if (value !== null && typeof value === "object")
    for (const v of Object.values(value)) strings(v, out)
  return out
}

/** Throws if any string in the lines would change under redaction. */
export function assertRedacted(lines: readonly LogLine[]): void {
  for (const line of lines) {
    for (const text of strings(line)) {
      if (redactText(text) !== text) {
        throw new Error(
          `unredacted log value in ${line.event}: ${redactText(text)}`
        )
      }
    }
  }
}

/**
 * True when each named field equals the line's (toEqual, matchers allowed).
 * Compared one key at a time: a missing field reaches the matcher as
 * undefined, so matchers like expect.not.stringContaining work on it.
 */
function hasFields(line: LogLine, fields: Record<string, unknown>): boolean {
  return Object.entries(fields).every(([key, expected]) => {
    try {
      expect(line[key]).toEqual(expected)
      return true
    } catch {
      return false
    }
  })
}

export type CapturedLogs = {
  readonly lines: LogLine[]
  expectLogged(event: string, fields?: Record<string, unknown>): LogLine
  restore(): void
}

/** Captures structured log lines until the test ends (or restore()). */
export function captureLogs(): CapturedLogs {
  const lines: LogLine[] = []
  const spies = METHODS.map((method) =>
    vi.spyOn(console, method).mockImplementation((value: unknown) => {
      if (value !== null && typeof value === "object" && "event" in value) {
        lines.push(value as LogLine)
      }
    })
  )
  const restore = () => {
    for (const spy of spies) spy.mockRestore()
  }
  onTestFinished(restore)
  return {
    lines,
    expectLogged(event, fields = {}) {
      assertRedacted(lines)
      const line = lines.find((l) => l.event === event && hasFields(l, fields))
      if (!line) {
        const seen = lines.map((l) => JSON.stringify(l)).join("\n  ")
        throw new Error(
          `no "${event}" line with ${JSON.stringify(fields)}; captured:\n  ${seen || "(none)"}`
        )
      }
      return line
    },
    restore,
  }
}
