import {
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
  vi,
} from "vite-plus/test"
import type { Turnstile } from "./human-check.ts"
import { loadTurnstile, type ScriptHost } from "./turnstile-script.ts"

const turnstile = {} as Turnstile

function page(nonce: string | undefined = "abc123") {
  const scripts: HTMLScriptElement[] = []
  const removed: unknown[] = []
  const host: ScriptHost = {
    document: {
      querySelector: () => (nonce ? { nonce } : null),
      createElement: () =>
        ({
          remove() {
            removed.push(this)
          },
        }) as HTMLScriptElement,
      head: { appendChild: (script) => scripts.push(script) },
    },
  }
  const event = new Event("load")
  return {
    host,
    scripts,
    removed,
    arrives: () => {
      host.turnstile = turnstile
      scripts.at(-1)?.onload?.(event)
    },
    runsEmpty: () => scripts.at(-1)?.onload?.(event),
    fails: () => scripts.at(-1)?.onerror?.(event),
  }
}

describe("Cloudflare's script", () => {
  test("comes from Cloudflare, with the page's nonce", async () => {
    const { host, scripts, arrives } = page()
    const loading = loadTurnstile(host)
    expect(scripts).toEqual([
      expect.objectContaining({
        src: "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit",
        async: true,
        nonce: "abc123",
      }),
    ])
    arrives()
    expect(await loading).toBe(turnstile)
  })

  test("is on the page once, however often it's asked for", async () => {
    const { host, scripts, arrives } = page()
    const both = [loadTurnstile(host), loadTurnstile(host)]
    arrives()
    expect(await Promise.all(both)).toEqual([turnstile, turnstile])
    expect(await loadTurnstile(host)).toBe(turnstile)
    expect(scripts).toHaveLength(1)
  })

  test("blocked: gone from the page, and the next ask loads it anew", async () => {
    const { host, scripts, removed, fails, arrives } = page()
    const blocked = loadTurnstile(host)
    fails()
    await expect(blocked).rejects.toThrow("script blocked")
    expect(removed).toEqual([scripts[0]])
    const again = loadTurnstile(host)
    arrives()
    expect(await again).toBe(turnstile)
    expect(scripts).toHaveLength(2)
  })

  test("a file that isn't Turnstile", async () => {
    const { host, runsEmpty } = page()
    const loading = loadTurnstile(host)
    runsEmpty()
    await expect(loading).rejects.toThrow("not turnstile")
  })

  describe("that never comes", () => {
    beforeEach(() => void vi.useFakeTimers())
    afterEach(() => void vi.useRealTimers())

    test("is given up on after ten seconds", async () => {
      await Promise.all([
        expect(loadTurnstile(page().host)).rejects.toThrow("too late"),
        vi.advanceTimersByTimeAsync(10_000),
      ])
    })
  })
})
