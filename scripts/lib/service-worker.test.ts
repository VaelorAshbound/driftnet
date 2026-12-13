import { describe, expect, test } from "vite-plus/test"
import {
  injectPrecache,
  PRECACHE_PLACEHOLDER,
  precacheEntries,
} from "./service-worker.ts"

// DN-10: the build hands the service worker its precache list.
describe("precacheEntries", () => {
  test("hashed build files by URL alone, public files with a content revision", () => {
    const entries = precacheEntries(
      ["assets/index-abc.js", "assets/style-def.css", "sw.js", ".vite/x.json"],
      [
        { path: "favicon.svg", content: "<svg/>" },
        { path: "icons/icon-192.png", content: new Uint8Array([1, 2, 3]) },
      ]
    )
    expect(entries.slice(0, 2)).toEqual([
      { url: "/assets/index-abc.js", revision: null },
      { url: "/assets/style-def.css", revision: null },
    ])
    expect(entries.slice(2).map((e) => e.url)).toEqual([
      "/favicon.svg",
      "/icons/icon-192.png",
    ])
    for (const e of entries.slice(2))
      expect(e.revision).toMatch(/^[0-9a-f]{16}$/)
  })

  test("a public file's revision changes with its content, and only then", () => {
    const rev = (content: string) =>
      precacheEntries([], [{ path: "favicon.svg", content }])[0]?.revision
    expect(rev("<svg/>")).toBe(rev("<svg/>"))
    expect(rev("<svg/>")).not.toBe(rev("<svg></svg>"))
  })

  test("never the headers file, robots.txt or the worker itself", () => {
    const entries = precacheEntries(
      [],
      [
        { path: "_headers", content: "/*" },
        { path: "robots.txt", content: "User-agent: *" },
        { path: "sw.js", content: "" },
      ]
    )
    expect(entries).toEqual([])
  })
})

describe("injectPrecache", () => {
  const entries = [{ url: "/assets/a.js", revision: null }]

  test("replaces the one placeholder with the list", () => {
    const code = `new S({precacheEntries:${PRECACHE_PLACEHOLDER}})`
    expect(injectPrecache(code, entries)).toBe(
      'new S({precacheEntries:[{"url":"/assets/a.js","revision":null}]})'
    )
  })

  test.each([
    ["missing", "new S({})"],
    ["twice", `${PRECACHE_PLACEHOLDER};${PRECACHE_PLACEHOLDER}`],
  ])("throws when the placeholder is %s", (_case, code) => {
    expect(() => injectPrecache(code, entries)).toThrow(/placeholder/)
  })
})
