import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, test } from "vite-plus/test"

// DN-6: patches/void@<version>.patch takes Void's POST /__void/queue and
// POST /__void/scheduled out of the deployed Worker. Void's deploy wrapper
// adds them in front of our own fetch (and its checks) once queues/ or a
// cron exist, and the cron one accepts a caller holding CRON_SECRET
// (gotchas, "Void crons and queues"). Cloudflare calls queue() and
// scheduled() directly, so nothing needs them. GET /__void/ready stays:
// Void's deploy polls it (it answers { ready, versionId }, no app data).
const dist = join("node_modules", "void", "dist")
const wrappers = readdirSync(dist).filter((f) => /^wrapper-.*\.mjs$/.test(f))

// vite.config.ts leaves this plugin out by its name: a new name would bring
// it back without a word.
test("Void still calls its dev migrations void:migrations", () => {
  expect(readFileSync(join(dist, "index.mjs"), "utf8")).toContain(
    'name: "void:migrations"'
  )
})

describe("the Void patch", () => {
  test("is registered for the installed Void version", () => {
    const { version } = JSON.parse(
      readFileSync(join("node_modules", "void", "package.json"), "utf8")
    ) as { version: string }
    const workspace = readFileSync("pnpm-workspace.yaml", "utf8")
    expect(workspace).toContain(
      `  void@${version}: patches/void@${version}.patch`
    )
  })

  test("the deploy wrapper builds no queue or cron route", () => {
    expect(wrappers).toHaveLength(1)
    const source = readFileSync(join(dist, wrappers[0] ?? ""), "utf8")
    // The right file: it still builds the readiness route.
    expect(source).toContain("function generateWrapperSource(")
    expect(source).toContain('url.pathname === \\"/__void/ready\\"')
    expect(source).not.toContain("/__void/queue")
    expect(source).not.toContain("/__void/scheduled")
    expect(source).toContain("driftnet patch (DN-6)")
  })
})

// DN-58: the deploy builds queues/ and crons/ on their own and copies one file
// of it into the Worker. Once they reached the AI SDK, which imports parts of
// itself later, there were three: Cloudflare refused the upload (10021).
test("the deploy builds the jobs' code as the one file it copies", () => {
  const source = readFileSync(join(dist, wrappers[0] ?? ""), "utf8")
  const build = source.split('fileName: "__void_handlers"')[1]?.split("});")[0]
  expect(build).toContain("output: { codeSplitting: false }")
})

// DN-16: on Void's own platform the wrapper also gets POST /__void/migrate
// once db/migrations has files. Not patched out, since a deploy straight to
// Cloudflare, which ours is, never asks for it. Ours run before the deploy, as
// the owner role (scripts/db-migrate.ts), which the Worker must never be.
test("our kind of deploy adds no route that runs migrations", () => {
  const start = "\nasync function prepareCloudflareFrameworkArtifact("
  const found = readdirSync(dist)
    .filter((f) => /^deploy-.*\.mjs$/.test(f))
    .map((f) => readFileSync(join(dist, f), "utf8").split(start)[1])
    .filter((body) => body !== undefined)
  expect(found).toHaveLength(1)
  expect(found[0]?.split("\n}\n")[0]).toContain("hasMigrations: false,")
})
