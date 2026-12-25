import { readFileSync } from "node:fs"
import { describe, expect, test } from "vite-plus/test"
import {
  CACHE_ID_PLACEHOLDER,
  injectCacheId,
  injectPrecache,
  PRECACHE_PLACEHOLDER,
  precacheEntries,
  serviceWorker,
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

describe("precacheEntries: which public files", () => {
  test("only the favicon, the manifest and a notification's icons", () => {
    const entries = precacheEntries(
      [],
      [
        { path: "favicon.svg", content: "a" },
        { path: "manifest.webmanifest", content: "b" },
        { path: "icons/icon-192.png", content: "c" },
        { path: "icons/monochrome-512.png", content: "c" },
        // Read by the phone's system, without the worker (DN-43).
        { path: "icons/icon-512.png", content: "c" },
        { path: "icons/maskable-192.png", content: "c" },
        { path: "icons/maskable-512.png", content: "c" },
        // The host serves none of these, so precaching them would fail
        // every install (review of PR #29).
        { path: "_redirects", content: "d" },
        { path: ".assetsignore", content: "e" },
        { path: ".well-known/security.txt", content: "f" },
        { path: "notes.txt", content: "g" },
        { path: "sw-kill.js", content: "h" },
        { path: "icons/.DS_Store", content: "i" },
      ]
    )
    expect(entries.map((e) => e.url)).toEqual([
      "/favicon.svg",
      "/manifest.webmanifest",
      "/icons/icon-192.png",
      "/icons/monochrome-512.png",
    ])
  })

  test("every icon the worker names is there without a connection", () => {
    const named = readFileSync("src/sw-push.ts", "utf8").match(
      /icons\/[\w-]+\.png/g
    )
    expect(named).toHaveLength(2)
    const files = (named ?? []).map((path) => ({ path, content: "a" }))
    expect(precacheEntries([], files)).toHaveLength(2)
  })

  test("a public file under assets/ is a build error", () => {
    // It would be listed twice (Serwist then refuses to start) and get the
    // year-long immutable cache meant for hashed build files.
    expect(() =>
      precacheEntries([], [{ path: "assets/logo.svg", content: "a" }])
    ).toThrow(/public\/assets\/logo\.svg/)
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

describe("injectCacheId", () => {
  test("replaces the one placeholder with the id, as a string", () => {
    const code = `n=\`\${${CACHE_ID_PLACEHOLDER}}-precache-\``
    expect(injectCacheId(code, "driftnet-b1")).toBe(
      'n=`${"driftnet-b1"}-precache-`'
    )
  })

  test.each([
    ["missing", "new S({})"],
    ["twice", `${CACHE_ID_PLACEHOLDER};${CACHE_ID_PLACEHOLDER}`],
  ])("throws when the placeholder is %s", (_case, code) => {
    expect(() => injectCacheId(code, "driftnet-b1")).toThrow(/placeholder/)
  })
})

// The real nested build (a few seconds): what the plugin adds to a build.
// The build's warnings, from the last emitted() call.
let warnings: string[] = []
async function emitted(kill = false) {
  warnings = []
  const plugin = serviceWorker({
    entry: "src/sw.ts",
    killEntry: "src/sw-kill.ts",
    publicDir: "public",
    kill,
  })
  const files: Record<string, string> = {}
  const context = {
    emitFile: (file: { fileName: string; source: string }) => {
      files[file.fileName] = file.source
    },
    warn: (message: string) => {
      warnings.push(message)
    },
  }
  const hook = plugin.generateBundle as unknown as (
    this: typeof context,
    output: object,
    bundle: Record<string, object>
  ) => Promise<void>
  await hook.call(context, {}, { "assets/index-abc.js": {} })
  return files
}

describe("serviceWorker plugin", () => {
  test("a normal build: /sw.js with the list, one classic script", async () => {
    const files = await emitted()
    expect(files["sw.js"]).toContain(
      '{"url":"/assets/index-abc.js","revision":null}'
    )
    expect(files["sw.js"]).not.toContain("process.env")
  }, 60_000)

  test("each build names its precache anew, even from the same files", async () => {
    // A server-only fix (a header, say) leaves the file list as it was, and
    // a cache an XSS wrote into must still not survive it (ADR 0002).
    const id = (code = "") => /"driftnet-([0-9a-f]{12})"/.exec(code)?.[1]
    const first = id((await emitted())["sw.js"])
    const second = id((await emitted())["sw.js"])
    expect(first).toMatch(/^[0-9a-f]{12}$/)
    expect(second).toMatch(/^[0-9a-f]{12}$/)
    expect(second).not.toBe(first)
  }, 60_000)

  test("every build also ships the emergency worker as /sw-kill.js", async () => {
    const files = await emitted()
    expect(Object.keys(files).sort()).toEqual(["sw-kill.js", "sw.js"])
    expect(files["sw-kill.js"]).toContain("unregister")
  }, 60_000)

  test("an emergency build serves the kill worker as /sw.js", async () => {
    const files = await emitted(true)
    expect(files["sw.js"]).toBe(files["sw-kill.js"])
    expect(files["sw.js"]).not.toContain("precache")
  }, 60_000)

  test("only an emergency build warns, so it can't ship unnoticed", async () => {
    await emitted()
    expect(warnings).toEqual([])
    await emitted(true)
    expect(warnings).toEqual([
      "EMERGENCY: /sw.js is the kill worker (DRIFTNET_SW_KILL=1, ADR 0002)",
    ])
  }, 60_000)
})
